// Auto mode of the plan: it writes the day's plan (sized to the quota left) and then types it into the open panes by itself,
// one stage at a time. A stage's tasks go to their panes together; the next stage starts when every pane of the one before
// has gone idle again. It stops, and says why in a notification, when a pane it needs waits for the person or an account a
// pane uses has under 20 % left in a window. It never opens a pane and never changes a pane's model or account.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { MAX_LINE_CHARS } from "./agents.ts";
import { CONFIG_DIR } from "./auth.ts";
import { gatherMonitor, QUOTA_LOW, type MonPane } from "./monitor.ts";
import { planService, scopeMonitor, stageOf, type Plan, type PlanLine, type PlanService } from "./monitor-plan.ts";
import { accountFor, readActive } from "./pane-account.ts";
import { freshQuota } from "./quota-refresh.ts";
import type { QuotaSnapshot, QuotaWindow } from "./quota.ts";
import type { PushPayload } from "./push.ts";
import { replyTo, type Replied } from "./reply-routes.ts";

export interface Sent {
  paneId: string;
  stage: number;
  at: number;
  /** The pane was seen working after the message: an agent that has only not started yet is not finished. */
  seenWorking: boolean;
}

export interface AutoRun {
  state: "off" | "planning" | "running" | "stopped" | "done";
  at: number;
  stage: number;
  /** The plan being run: a plan written meanwhile (by the person) ends the run. */
  planMadeAt: number;
  sent: Sent[];
  /** Why it stopped, or how it ended. */
  message: string;
}

const off = (): AutoRun => ({ state: "off", at: 0, stage: 0, planMadeAt: 0, sent: [], message: "" });

/** A pane that went idle this long ago, and whose agent has had time to start, has finished its stage. */
const SETTLE_MS = 15_000;
const START_GRACE_MS = 90_000;

/** What is left on the account a pane uses. An omp pane that does not say which of several Anthropic accounts it is on counts with the best of them, so only a run where every candidate is low is stopped. */
export function paneWindows(p: MonPane, snap: QuotaSnapshot, active = readActive(p.paneId)): QuotaWindow[] {
  const a = accountFor(p.agent, p.agent === "omp" ? active : null, snap);
  if (a.provider === "alibaba-token-plan") {
    const plan = snap.providers.find((x) => x.id === "alibaba");
    return plan && plan.staleAt === undefined ? plan.windows : []; // an old reading must not stop a run
  }
  if (a.windows.length) return a.windows;
  const best = new Map<string, QuotaWindow>();
  for (const c of a.candidates ?? []) for (const w of c.windows) if (!best.has(w.key) || w.remaining > best.get(w.key)!.remaining) best.set(w.key, w);
  return [...best.values()];
}

/** The first pane whose account is under the floor, as text; null when none is. */
export function lowQuota(panes: MonPane[], snap: QuotaSnapshot, active?: (id: string) => ReturnType<typeof readActive>): string | null {
  for (const p of panes) {
    for (const w of paneWindows(p, snap, active ? active(p.paneId) : undefined)) {
      if (w.remaining < QUOTA_LOW) return `${p.name}: ${w.label ?? w.key} quota ${Math.round(w.remaining)}% left`;
    }
  }
  return null;
}

/** What a stage types into one pane. */
export function autoText(lines: PlanLine[], day: string, stage: number): string {
  const rows = lines.map((l, i) => `${i + 1}. ${l.task}${l.taskId ? ` (task ${l.taskId})` : ""}, about ${l.minutes} min`);
  return `Plan for ${day}, stage ${stage}, in this order:\n${rows.join("\n")}\nWhen these are done, stop and wait: the next stage comes later.`.slice(0, MAX_LINE_CHARS);
}

const stagesOf = (plan: Plan): number[] => [...new Set(plan.lines.filter((l) => l.paneId && !l.skip).map((l) => stageOf(l.stage)))].sort((a, b) => a - b);

export class AutoRunner {
  private busy = false;

  constructor(
    private readonly plans: Pick<PlanService, "get" | "generate">,
    private readonly deliver: (p: PushPayload) => Promise<number>,
    private readonly monitor: typeof gatherMonitor = gatherMonitor,
    private readonly quota: () => Promise<QuotaSnapshot> = () => freshQuota(),
    private readonly send: (paneId: string, text: string) => Promise<Replied> = (id, t) => replyTo(id, t),
    private readonly file = join(CONFIG_DIR, "monitor-auto.json"),
    private readonly now: () => number = Date.now,
    private readonly active: (id: string) => ReturnType<typeof readActive> = readActive,
  ) {}

  get(): AutoRun {
    try {
      return { ...off(), ...(JSON.parse(readFileSync(this.file, "utf8")) as Partial<AutoRun>) };
    } catch {
      return off();
    }
  }

  private write(r: AutoRun): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(r), { mode: 0o600 });
    renameSync(tmp, this.file);
  }

  private async stop(reason: string, kind: PushPayload["kind"] = "needs", notify = true): Promise<void> {
    this.write({ ...this.get(), state: "stopped", at: this.now(), message: reason });
    if (notify) await this.deliver({ title: "Auto run stopped", body: reason, paneId: null, view: "monitor", tag: "monitor-auto", kind }).catch(() => 0);
  }

  /** The person's Stop. */
  async halt(): Promise<void> {
    if (["planning", "running"].includes(this.get().state)) await this.stop("Stopped by you.", "needs", false);
  }

  /** Writes a plan (sized to the quota left) for the chosen panes and starts running it. False when a run is already going. */
  async start(): Promise<boolean> {
    if (["planning", "running"].includes(this.get().state)) return false;
    const began = this.now();
    this.write({ ...off(), state: "planning", at: began });
    try {
      const { settings } = this.plans.get();
      const panes = scopeMonitor(await this.monitor(), settings.paneIds).panes;
      const low = lowQuota(panes, await this.quota(), this.active);
      if (low) await this.stop(`Not started: ${low}.`, "quota");
      else if (!(await this.plans.generate(false))) await this.stop("A plan is being written already: try again in a minute.", "needs", false);
      else if (this.get().state === "planning") {
        const { plan, status } = this.plans.get();
        const first = plan && plan.madeAt >= began ? stagesOf(plan)[0] : undefined;
        if (!plan || plan.madeAt < began) await this.stop(status.state === "failed" ? `The plan was not written: ${status.error}` : "The plan was not written.");
        else if (first === undefined) await this.stop("No task in the plan has an open pane to go to: open a pane for the project or pick other panes.");
        else {
          this.write({ ...off(), state: "running", at: this.now(), stage: first, planMadeAt: plan.madeAt });
          await this.tick();
        }
      }
    } catch (err) {
      await this.stop(`Could not start: ${(err as Error).message}`);
    }
    return true;
  }

  /** One step of a run: check the stop conditions, send what is due, move to the next stage when this one is finished. */
  async tick(): Promise<void> {
    const run = this.get();
    if (run.state !== "running" || this.busy) return;
    this.busy = true;
    try {
      await this.step(run);
    } catch (err) {
      await this.stop(`Auto run failed: ${(err as Error).message}`);
    } finally {
      this.busy = false;
    }
  }

  private async step(run: AutoRun): Promise<void> {
    const { plan } = this.plans.get();
    if (!plan || plan.madeAt !== run.planMadeAt) return this.stop("The plan was written again: the run ended.", "needs", false);
    const at = this.now();
    const panes = new Map((await this.monitor()).panes.map((p) => [p.paneId, p]));
    const mine = plan.lines.filter((l) => l.paneId && !l.skip && stageOf(l.stage) === run.stage);
    const groups = new Map<string, PlanLine[]>();
    for (const l of mine) groups.set(l.paneId!, [...(groups.get(l.paneId!) ?? []), l]);

    // A pane that has not finished its stage and is not a closed one: these are the ones the stop conditions look at.
    const sent = run.sent.map((s) => {
      const p = panes.get(s.paneId);
      return p?.status === "working" && !s.seenWorking ? { ...s, seenWorking: true } : s;
    });
    const finished = (s: Sent): boolean => {
      const p = panes.get(s.paneId);
      return !p || (p.status === "idle" && p.forMs >= SETTLE_MS && (s.seenWorking || at - s.at > START_GRACE_MS));
    };
    const live = [...groups.keys()].filter((id) => panes.has(id) && !sent.some((s) => s.paneId === id && s.stage === run.stage && finished(s)));
    const livePanes = live.map((id) => panes.get(id)!);

    const waiting = livePanes.find((p) => p.status === "attention");
    if (waiting) return this.stop(`${waiting.name} waits for you.`);
    const low = lowQuota(livePanes, await this.quota(), this.active);
    if (low) return this.stop(low, "quota");

    for (const [id, lines] of groups) {
      const p = panes.get(id);
      if (!p || sent.some((s) => s.paneId === id && s.stage === run.stage)) continue;
      if (p.status !== "idle") continue; // busy with the person's own work: it gets its turn when it is free
      const done = await this.send(id, autoText(lines, plan.for, run.stage));
      if (!done.ok) return this.stop(`${p.name}: ${done.error}`);
      sent.push({ paneId: id, stage: run.stage, at, seenWorking: false });
    }

    const allSent = [...groups.keys()].every((id) => !panes.has(id) || sent.some((s) => s.paneId === id && s.stage === run.stage));
    const allDone = allSent && [...groups.keys()].every((id) => !panes.has(id) || sent.filter((s) => s.paneId === id && s.stage === run.stage).every(finished));
    if (!allDone) return this.write({ ...run, sent });
    const next = stagesOf(plan).find((s) => s > run.stage);
    if (next === undefined) {
      const loose = plan.lines.filter((l) => !l.paneId && !l.skip).length;
      this.write({ ...run, sent, state: "done", at, message: `All stages ran${loose ? `; ${loose} task${loose === 1 ? " has" : "s have"} no pane yet` : ""}.` });
      await this.deliver({ title: "Auto run finished", body: this.get().message, paneId: null, view: "monitor", tag: "monitor-auto", kind: "finish" }).catch(() => 0);
      return;
    }
    this.write({ ...run, sent: [], stage: next, at });
  }

  watch(everyMs = 20_000): void {
    setInterval(() => void this.tick(), everyMs).unref();
  }
}

let shared: AutoRunner | undefined;
export const autoRunner = (deliver?: (p: PushPayload) => Promise<number>): AutoRunner => (shared ??= new AutoRunner(planService(), deliver ?? (async () => 0)));
