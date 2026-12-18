// The day's plan: at the end of the day (or on a tap) a cheap model reads the monitor and writes tomorrow's work as lines of
// task, minutes and the pane that should take it. It only writes the plan; nothing is typed into a pane, and a line's Send is
// a confirmed tap on the phone. The numbers it was given come from the monitor, not from the model.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";
import { localDay } from "./digest.ts";
import { CONTEXT_HIGH, gatherMonitor, type Monitor, type MonPane, type OpenTask } from "./monitor.ts";
import { askOmp, type OneShot } from "./oneshot.ts";
import { localMinutes, minutes as hhmm } from "./push-prefs.ts";
import type { PushPayload } from "./push.ts";
import { MODEL_RE } from "./routine-models.ts";

export interface PlanLine {
  /** The task's title: its description on the board, or a short follow-up the model named for an issue. */
  task: string;
  /** The board's id for it; null for a follow-up that is not on a board. */
  taskId: string | null;
  project: string;
  /** An estimate, in minutes. */
  minutes: number;
  paneId: string | null;
  pane: string | null;
  why: string;
}

export interface Plan {
  /** The local day the plan is for, YYYY-MM-DD. */
  for: string;
  madeAt: number;
  summary: string;
  lines: PlanLine[];
}

export interface PlanSettings {
  enabled: boolean;
  /** HH:MM in `tz`. */
  time: string;
  tz: string;
  /** Push a notification when the plan is ready. */
  notify: boolean;
  /** Empty: omp's default model. */
  model: string;
  /** The panes the plan is for; null is every agent pane. Ids that no longer exist are ignored. */
  paneIds: string[] | null;
  /** The local day the scheduled plan last ran, so a day gets one. */
  lastDay: string | null;
}

export const defaultPlanSettings = (): PlanSettings => ({ enabled: true, time: "17:30", tz: Intl.DateTimeFormat().resolvedOptions().timeZone, notify: true, model: "", paneIds: null, lastDay: null });

/** The monitor narrowed to the chosen panes: only their projects' tasks are planned, and only the issues that concern them. A choice that matches no open pane plans for all of them rather than for nothing. */
export function scopeMonitor(m: Monitor, paneIds: string[] | null): Monitor {
  const chosen = paneIds ? m.panes.filter((p) => paneIds.includes(p.paneId)) : m.panes;
  if (!paneIds || !chosen.length) return m;
  const projects = new Set(chosen.map((p) => p.folder));
  return {
    ...m,
    panes: chosen,
    open: m.open.filter((t) => projects.has(t.project)),
    issues: m.issues.filter((i) => (i.paneId ? chosen.some((p) => p.paneId === i.paneId) : i.project ? projects.has(i.project) : true)),
  };
}

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MAX_LINES = 40;
const MAX_OPEN = 60;
const MIN_MINUTES = 5;
const MAX_MINUTES = 480;
const PANE_DAY_MINUTES = 7 * 60;
const ASK_MS = 120_000;

/** The settings a request may set, or null when they are not valid. */
export function parsePlanSettings(body: unknown): Pick<PlanSettings, "enabled" | "time" | "tz" | "notify" | "model"> | null {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.enabled !== "boolean" || typeof b.notify !== "boolean" || typeof b.time !== "string" || typeof b.tz !== "string") return null;
  const model = typeof b.model === "string" ? b.model.trim() : "";
  if (!HHMM.test(b.time) || b.tz.length > 64 || (model && !MODEL_RE.test(model))) return null;
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: b.tz });
  } catch {
    return null;
  }
  return { enabled: b.enabled, time: b.time, tz: b.tz, notify: b.notify, model };
}

/** The day a plan made now is for: tomorrow once the afternoon has begun, otherwise the day that is still ahead. */
export const planDay = (tz: string, now: number): string => (localMinutes(tz, now) >= 12 * 60 ? localDay(tz, now + 24 * 3_600_000) : localDay(tz, now));

const span = (ms: number): string => (ms < 90_000 ? `${Math.max(1, Math.round(ms / 1000))} s` : ms < 90 * 60_000 ? `${Math.round(ms / 60_000)} min` : `${Math.round(ms / 360_000) / 10} h`);
const cut = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}\u2026` : s);

const RANK = { in_progress: 0, failed: 1, blocked: 2, todo: 3 } as const;
const rankOf = (t: OpenTask): number => RANK[t.status === "in-progress" ? "in_progress" : (t.status as "failed" | "blocked" | "todo")] ?? 4;

/** The open tasks the model sees: those of a project that has a pane first (only they can be given to an agent), then unfinished work before to-dos, so the cap drops the newest to-dos of projects with no pane. */
export function planTasks(open: OpenTask[], panes: MonPane[]): OpenTask[] {
  const staffed = new Set(panes.map((p) => p.folder));
  const lead = (t: OpenTask): number => (staffed.has(t.project) ? 0 : 1);
  return [...open].sort((a, b) => lead(a) - lead(b) || rankOf(a) - rankOf(b)).slice(0, MAX_OPEN);
}

/** Gives each line to a pane of its own project: the one with the least work so far, never one that waits for the person or has a nearly full context, and no pane more than a day's worth. The server decides this, not the model, so a line can never name a pane of another repository. */
export function assignPanes(lines: PlanLine[], panes: MonPane[]): PlanLine[] {
  const load = new Map<string, number>();
  return lines.map((l) => {
    const mine = panes.filter((p) => p.folder === l.project);
    const fit = mine
      .filter((p) => p.status !== "attention" && (p.contextPercent ?? 0) < CONTEXT_HIGH && (load.get(p.paneId) ?? 0) + l.minutes <= PANE_DAY_MINUTES)
      .sort((a, b) => (load.get(a.paneId) ?? 0) - (load.get(b.paneId) ?? 0) || Number(a.status === "working") - Number(b.status === "working") || (a.contextPercent ?? 0) - (b.contextPercent ?? 0));
    const pane = fit[0];
    if (pane) {
      load.set(pane.paneId, (load.get(pane.paneId) ?? 0) + l.minutes);
      return { ...l, paneId: pane.paneId, pane: pane.name };
    }
    if (!l.project) return l;
    return { ...l, paneId: null, pane: null, why: mine.length ? `No free pane in ${l.project}${l.why ? `; ${l.why}` : ""}` : `Open a pane for ${l.project}${l.why ? `; ${l.why}` : ""}` };
  });
}

export function planPrompt(m: Monitor, day: string): string {
  const panes = m.panes.map((p) => `- ${p.name} (project ${p.folder}, ${p.agent}): ${p.status === "attention" ? "WAITING for the person" : p.status}${p.status === "idle" ? "" : ` ${span(p.forMs)}`}${p.model ? `; model ${p.model}` : ""}${p.contextPercent === null ? "" : `; context ${Math.round(p.contextPercent)}%`}${p.lastPrompt ? `; last asked: ${cut(p.lastPrompt, 100)}` : ""}`);
  const tasks = planTasks(m.open, m.panes).map((t) => `- ${t.task_id} [${t.status}] project ${t.project}${t.phase ? `, phase ${t.phase}` : ""}: ${cut(t.description, 160)}`);
  const issues = m.issues.map((i) => `- ${i.text}`);
  return `You plan the next working day for a person who runs coding agents in tmux panes. You only write the plan: you cannot run commands or message any agent.
Plan ${day} as a work day of about 8 hours. Reply with JSON only, no Markdown fences and no other text, in this shape:
{"summary":"<at most 40 words: what the day is for and what to watch>","lines":[{"task":"<a task id from the list, or a short title for a follow-up from the issues>","project":"<project name>","minutes":<estimate>,"why":"<at most 15 words>"}]}
Rules:
- Every task that is in-progress, failed or blocked gets a line (a blocked one says what unblocks it in "why"); add the to-do tasks as the day allows, most important first.
- "minutes" is your honest estimate of agent time for that task, a multiple of 5 between 5 and 480. A pane is not given more than about 7 hours.
- Do not choose panes: the system gives each line to a pane of its own project. Plan every project's work, and say in "why" what unblocks a task that is blocked.
- A follow-up line (no task id) is allowed for an issue below, such as pushing commits or answering a waiting pane. Write nothing about things not listed.
- Order the lines by priority.

Panes, for context (${m.panes.length}):
${panes.join("\n") || "- none"}

Open tasks (${m.open.length}${m.open.length > MAX_OPEN ? `, the first ${MAX_OPEN} shown` : ""}):
${tasks.join("\n") || "- none"}

Issues today:
${issues.join("\n") || "- none"}`;
}

/** The plan out of the model's text; null when it holds no usable line. Panes come from `assignPanes`, never from the model. */
export function parsePlan(raw: string, panes: MonPane[], open: OpenTask[], day: string, now: number): Plan | null {
  const from = raw.indexOf("{");
  const to = raw.lastIndexOf("}");
  if (from < 0 || to <= from) return null;
  let j: { summary?: unknown; lines?: unknown };
  try {
    j = JSON.parse(raw.slice(from, to + 1)) as typeof j;
  } catch {
    return null;
  }
  if (!Array.isArray(j.lines)) return null;
  const byId = new Map(open.map((t) => [t.task_id, t]));
  const lines: PlanLine[] = [];
  for (const l of j.lines.slice(0, MAX_LINES) as Record<string, unknown>[]) {
    if (!l || typeof l !== "object" || typeof l.task !== "string" || !l.task.trim()) continue;
    const known = byId.get(l.task.trim());
    const mins = Number(l.minutes);
    const project = known?.project ?? (typeof l.project === "string" ? cut(l.project.trim(), 60) : "");
    lines.push({
      task: known ? cut(known.description || known.feature_slug || known.task_id, 160) : cut(l.task.trim(), 120),
      taskId: known?.task_id ?? null,
      project,
      minutes: Number.isFinite(mins) ? Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(mins / 5) * 5)) : 30,
      paneId: null,
      pane: null,
      why: typeof l.why === "string" ? cut(l.why.trim(), 140) : "",
    });
  }
  if (!lines.length) return null;
  return { for: day, madeAt: now, summary: typeof j.summary === "string" ? cut(j.summary.trim(), 400) : "", lines: assignPanes(lines, panes) };
}

export const totalMinutes = (lines: PlanLine[]): number => lines.reduce((n, l) => n + l.minutes, 0);
export const hours = (min: number): string => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`);

export function planPayload(p: Plan): PushPayload {
  const per = new Map<string, number>();
  for (const l of p.lines) per.set(l.pane ?? "no pane yet", (per.get(l.pane ?? "no pane yet") ?? 0) + l.minutes);
  return {
    title: `Plan for tomorrow: ${p.lines.length} task${p.lines.length === 1 ? "" : "s"}, ${hours(totalMinutes(p.lines))}`,
    body: [...per].map(([pane, min]) => `${pane}: ${hours(min)}`).slice(0, 6).join("\n"),
    paneId: null,
    view: "monitor",
    tag: "monitor-plan",
    kind: "digest",
  };
}

interface Saved {
  settings: PlanSettings;
  plan: Plan | null;
}

export type PlanState = { state: "idle" } | { state: "working"; since: number } | { state: "failed"; error: string };

export class PlanService {
  private status: PlanState = { state: "idle" };

  constructor(
    private readonly deliver: (p: PushPayload) => Promise<number>,
    private readonly monitor: () => Promise<Monitor> = gatherMonitor,
    private readonly ask: (text: string, model: string | null, ms: number) => Promise<OneShot> = askOmp,
    private readonly file = join(CONFIG_DIR, "monitor.json"),
    private readonly now: () => number = Date.now,
  ) {}

  private read(): Saved {
    try {
      const s = JSON.parse(readFileSync(this.file, "utf8")) as Partial<Saved>;
      return { settings: { ...defaultPlanSettings(), ...s.settings }, plan: s.plan ?? null };
    } catch {
      return { settings: defaultPlanSettings(), plan: null };
    }
  }

  private write(s: Saved): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(s, null, 2), { mode: 0o600 });
    renameSync(tmp, this.file);
  }

  get(): Saved & { status: PlanState } {
    return { ...this.read(), status: this.status };
  }

  /** Saves what the person chose. Turning it on after today's time has passed starts tomorrow rather than planning at once. */
  save(input: NonNullable<ReturnType<typeof parsePlanSettings>>): PlanSettings {
    const cur = this.read();
    const at = this.now();
    const passed = localMinutes(input.tz, at) >= hhmm(input.time);
    const settings: PlanSettings = { ...input, paneIds: cur.settings.paneIds, lastDay: input.enabled && passed ? localDay(input.tz, at) : null };
    this.write({ settings, plan: cur.plan });
    return settings;
  }

  /** Chooses the panes the plan is for; null for all. */
  setPanes(paneIds: string[] | null): void {
    const cur = this.read();
    this.write({ settings: { ...cur.settings, paneIds }, plan: cur.plan });
  }

  /** Writes a plan now. False when one is already being written. */
  async generate(scheduled: boolean): Promise<boolean> {
    if (this.status.state === "working") return false;
    this.status = { state: "working", since: this.now() };
    try {
      const { settings } = this.read();
      const m = scopeMonitor(await this.monitor(), settings.paneIds);
      const at = this.now();
      const day = planDay(settings.tz, at);
      const r = await this.ask(planPrompt(m, day), settings.model || null, ASK_MS);
      if (!r.ok) throw new Error(r.error);
      const plan = parsePlan(r.out, m.panes, m.open, day, at);
      if (!plan) throw new Error("The model's plan could not be read: try again.");
      this.write({ settings: this.read().settings, plan });
      this.status = { state: "idle" };
      if (scheduled && settings.notify) await this.deliver(planPayload(plan));
    } catch (err) {
      this.status = { state: "failed", error: (err as Error).message };
      if (scheduled) await this.deliver({ title: "Tomorrow's plan could not be written", body: (err as Error).message, paneId: null, view: "monitor", tag: "monitor-plan", kind: "digest" }).catch(() => 0);
    }
    return true;
  }

  /** Called every minute: plans once the day's time has come. */
  async tick(): Promise<boolean> {
    const { settings } = this.read();
    const at = this.now();
    if (!settings.enabled || settings.lastDay === localDay(settings.tz, at) || localMinutes(settings.tz, at) < hhmm(settings.time)) return false;
    this.write({ settings: { ...settings, lastDay: localDay(settings.tz, at) }, plan: this.read().plan }); // marks today done before the slow part
    return this.generate(true);
  }

  start(everyMs = 60_000): void {
    setInterval(() => void this.tick().catch((err: Error) => console.warn(`monitor plan failed: ${err.message}`)), everyMs).unref();
  }
}

let shared: PlanService | undefined;
export const planService = (deliver?: (p: PushPayload) => Promise<number>): PlanService => (shared ??= new PlanService(deliver ?? (async () => 0)));
