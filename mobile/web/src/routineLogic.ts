// Pure helpers for the routine cards in the Inbox: no DOM, unit-testable with bun.

import { agoLabel } from "./logic.ts";
import type { KnownRoutine, PlanStep, RoutineOption, RoutineRun, RoutineStep } from "./types.ts";

const WORD: Record<RoutineRun["status"], string> = {
  running: "running",
  waiting: "waiting for you",
  done: "done",
  failed: "failed",
  abandoned: "abandoned",
};

export const canRun = (r: RoutineRun): boolean => r.status !== "running" && r.status !== "waiting";
export const canRetry = (r: RoutineRun): boolean => r.status === "failed";
export const canStop = (r: RoutineRun): boolean => !canRun(r);

/** The step a failed run stopped at, or the one a live run is on; null when none stands out. */
export function stepOfNote(r: RoutineRun): string | null {
  const live = r.status === "failed" ? "failed" : r.status === "waiting" ? "waiting" : r.status === "running" ? "pending" : null;
  if (!live) return null;
  const hit = r.steps.find((s) => s.status === live) ?? (live === "pending" ? r.steps.find((s) => s.status === "retry") : undefined);
  return hit?.id ?? null;
}

/** How long a finished run took: "40s", "4m", "2h 5m"; empty under 5 seconds (an instant run has nothing to say) or without both times. */
export function tookLabel(r: Pick<RoutineRun, "started" | "finished">): string {
  const ms = Date.parse(r.finished ?? "") - Date.parse(r.started);
  return ms >= 5_000 ? spanLabel(ms) : "";
}

export const spanLabel = (ms: number): string => {
  const m = Math.floor(ms / 60_000);
  if (m < 1) return `${Math.round(ms / 1000)}s`;
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`;
};

/** Whether a result that quotes CI says it went well, badly, or nothing: a red build must not read like a green one. */
export function resultTone(result: string): "ok" | "bad" | "plain" {
  const m = /\bCI:\s*([a-z_]+)/i.exec(result);
  if (!m) return "plain";
  const word = m[1]!.toLowerCase();
  if (word === "success") return "ok";
  return word === "in_progress" || word === "queued" || word === "pending" ? "plain" : "bad";
}

/** The line a card shows for a run's result: its own on a finished run, else the run before's. */
export function resultNote(r: RoutineRun): { label: string; text: string; tone: "ok" | "bad" | "plain" } | null {
  const text = r.result ?? r.previous?.result;
  return text ? { label: `${r.result ? "Last result" : "Previous run's result"}: `, text, tone: resultTone(text) } : null;
}

/** "failed at scan · 12m ago", "waiting for you at pick · 2h ago", "done · took 4m · 3d ago". */
export function runLine(r: RoutineRun, now = Date.now()): string {
  const at = stepOfNote(r);
  // A pass can start hours before it asks its question, and "waiting 3h" for one asked 5 minutes ago would send the person off for nothing.
  const asked = r.status === "waiting" ? Date.parse(r.steps.find((s) => s.status === "waiting")?.since ?? "") : NaN;
  const t = Number.isNaN(asked) ? Date.parse(r.finished ?? r.started) : asked;
  const when = Number.isNaN(t) ? "" : ` · ${agoLabel(t, now)}`;
  // The History lists many runs, and a pile of identical empty ones must not read like a pile of successes.
  const word = skippedNote(r) ? "done, nothing ran" : WORD[r.status];
  const task = r.task ? ` · task ${r.task.index}/${r.task.total}${r.task.label ? `: ${r.task.label}` : ""}` : "";
  const took = tookLabel(r);
  return `${at ? `${word} at ${at}` : word}${task}${took ? ` · took ${took}` : ""}${when}`;
}

/** "09:05" in this device's time, from an RFC 3339 stamp; empty when it is not one. */
export function clockOf(iso: string): string {
  const t = new Date(iso);
  return Number.isNaN(t.getTime()) ? "" : `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
}

/** The engine ends the error of a step the agent or service turned away for rate with this start; such a step waits instead of failing. */
const limitedNote = (s: RoutineStep): boolean => s.error?.startsWith("rate limited:") === true;

/** "scan: done · 3 items", "pick: waiting", "fetch: failed · auth: the login was refused". */
export function stepLine(s: RoutineStep): string {
  if (s.status === "retry" && s.retryAt) return `${s.id}: ${limitedNote(s) ? "rate limited, " : ""}tries again at ${clockOf(s.retryAt)}${s.error && !limitedNote(s) ? ` · ${s.error}` : ""}`;
  const items = s.items === undefined ? "" : ` · ${s.items} ${s.items === 1 ? "item" : "items"}`;
  return `${s.id}: ${s.status}${items}${s.error ? ` · ${s.error}` : ""}`;
}

/** A run's steps split into the ones that did something and the names of the ones a `when` skipped: a loop pass often skips most of the file, and a list of "skipped" lines hides the one that ran. */
export function stepGroups(steps: RoutineStep[]): { ran: RoutineStep[]; skipped: string[] } {
  return { ran: steps.filter((s) => s.status !== "skipped"), skipped: steps.filter((s) => s.status === "skipped").map((s) => s.id) };
}

/** "3", "3, 4 skipped" (the count in a Steps heading). */
export function stepsCount(steps: RoutineStep[]): string {
  const { ran, skipped } = stepGroups(steps);
  return skipped.length ? `${ran.length}, ${skipped.length} skipped` : String(ran.length);
}

/** Why a run failed: the run's own error, else the failed step's. */
export const failureText = (r: RoutineRun): string | null =>
  r.status !== "failed" ? null : (r.error ?? r.steps.find((s) => s.status === "failed")?.error ?? null);

/** A file name from whatever was typed: "Koufu daily tasks" -> "koufu-daily-tasks". Empty when nothing usable is left. */
export const routineSlug = (typed: string): string =>
  typed.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/-{2,}/g, "-").replace(/^[-_]+|[-_]+$/g, "").slice(0, 64).replace(/-+$/, "");

/** What to tell the agent that rewrites a routine after a failed run; the person can change it before sending. Null when the run did not fail. */
export function fixRequest(r: RoutineRun): string | null {
  const why = failureText(r);
  if (!why) return null;
  const step = r.steps.find((s) => s.status === "failed")?.id;
  return `The last run failed${step ? ` at step "${step}"` : ""}: ${why.slice(0, 1200)}\nChange the routine so it does not fail like that.`;
}

/** What to tell the agent about a file `em` would not load. A refused folder gets a blank to fill in, since only the person knows it. */
export function badFileRequest(error: string): string {
  const folder = /cwd: .* is not a folder/.test(error);
  return `em refused this routine file: ${error.slice(0, 800)}\nChange it so em accepts it.${folder ? "\nThe project folder is: " : ""}`;
}

/** Routines that are defined but have no run yet. */
export const neverRun = (known: KnownRoutine[], runs: RoutineRun[]): KnownRoutine[] => known.filter((k) => !runs.some((r) => r.routine === k.name));

/** "mon,tue · 09:00-12:00 · every 2h", or "daily" for a routine with no schedule at all. */
export function scheduleLine(k: KnownRoutine): string {
  const parts = [k.days.join(","), k.windows.join(" "), k.repeat ? `every ${k.repeat}` : ""].filter(Boolean);
  return parts.length ? parts.join(" · ") : "daily";
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "next run today 14:30", "tomorrow 09:00", or "Mon 09:00"; null when none is known or it is more than a week off. */
export function nextLine(next: string | null | undefined, now = new Date()): string | null {
  const t = next ? new Date(next) : null;
  if (!t || Number.isNaN(t.getTime()) || t.getTime() - now.getTime() > 7 * 86_400_000) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const ahead = Math.round((day(t) - day(now)) / 86_400_000);
  const at = `${pad(t.getHours())}:${pad(t.getMinutes())}`;
  return `next run ${ahead <= 0 ? "today" : ahead === 1 ? "tomorrow" : DAYS[t.getDay()]} ${at}`;
}

/** The time-window schedule of a routine file, as `em routine list` reports it: empty `days` means every day; a window is "HH:MM-HH:MM" with the end minute excluded, as in the engine. */
export interface Schedule { days: string[]; windows: string[] }

const windowSpan = (w: string): [number, number] | null => {
  const m = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})$/.exec(w.trim());
  if (!m) return null;
  const a = +(m[1] ?? 0) * 60 + +(m[2] ?? 0), b = +(m[3] ?? 0) * 60 + +(m[4] ?? 0);
  return b > a ? [a, b] : null;
};

const dayOk = (days: string[], d: Date): boolean => days.length === 0 || days.some((x) => x.trim().slice(0, 3).toLowerCase() === (DAYS[d.getDay()] ?? "").toLowerCase());

/** Whether the schedule lets work happen at this moment: any listed day (or every day when none is), inside a window (or any time when none is). */
export function openNow(s: Schedule, now = new Date()): boolean {
  if (!dayOk(s.days, now)) return false;
  const spans = s.windows.map(windowSpan).filter((x): x is [number, number] => x !== null);
  const t = now.getHours() * 60 + now.getMinutes();
  return spans.length === 0 || spans.some(([a, b]) => a <= t && t < b);
}

/** The next moment the schedule opens after `now`, or null when it does not open within 8 days. */
export function nextOpen(s: Schedule, now = new Date()): Date | null {
  const spans = s.windows.map(windowSpan).filter((x): x is [number, number] => x !== null).sort((a, b) => a[0] - b[0]);
  for (let ahead = 0; ahead <= 8; ahead++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead);
    if (!dayOk(s.days, d)) continue;
    if (spans.length === 0) {
      if (d.getTime() > now.getTime()) return d;
      continue;
    }
    for (const [a] of spans) {
      const t = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(a / 60), a % 60, 0, 0);
      if (t.getTime() > now.getTime()) return t;
    }
  }
  return null;
}

/** Why a run marked running is not moving: the routine sits outside its time windows. null when the run could move now or the schedule is not known. */
export function breakNote(r: RoutineRun, s: Schedule, now = Date.now()): string | null {
  if (r.status !== "running" || r.live === true || r.current) return null;
  if (r.steps.some((st) => st.status === "retry" && st.retryAt)) return null; // the retry note owns this run
  const at = new Date(now);
  if (openNow(s, at)) return null;
  const next = nextOpen(s, at);
  if (!next) return null;
  const when = nextLine(next.toISOString(), at)?.replace("next run ", "") ?? `${DAYS[next.getDay()]} ${clockOf(next.toISOString())}`;
  return `On a break, outside its time windows: it continues ${when}.`;
}

/** "pass 2 of 3 · until 19:00", or "loop over: 3 passes done"; null for a routine without a loop. */
export function loopLine(l: KnownRoutine["loop"]): string | null {
  if (!l) return null;
  if (l.over) return `loop over: ${l.over}`;
  const t = l.until ? new Date(l.until) : null;
  const pad = (n: number) => String(n).padStart(2, "0");
  const until = !l.until ? "" : t && !Number.isNaN(t.getTime()) ? ` · until ${pad(t.getHours())}:${pad(t.getMinutes())}` : ` · until ${l.until}`;
  const source = l.from ? `tasks from ${l.from} · ` : l.tasks ? `${l.tasks} task${l.tasks === 1 ? "" : "s"} · ` : "";
  return `${source}pass ${l.pass + 1}${l.max ? ` of ${l.max}` : ""}${until}`;
}

/** One line per step, loop bodies indented: "work · run · 45m: omp -p …", "pick · gate · 3h: Which ticket?". */
export function planRows(plan: PlanStep[] | undefined, depth = 0): string[] {
  return (plan ?? []).flatMap((s) => {
    const facts = [s.kind, s.timeout, s.retries ? `${s.retries} ${s.retries === 1 ? "retry" : "retries"}` : "", s.on_error ? "carries on if it fails" : ""].filter(Boolean).join(" · ");
    return [`${"↳ ".repeat(depth)}${s.id} · ${facts}${s.what ? `: ${s.what}` : ""}`, ...planRows(s.steps, depth + 1)];
  });
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "on hold until Dec 20, 00:00", or "on hold" when the pause has no end. */
export function holdLine(p: { until: string | null }): string {
  const t = p.until ? new Date(p.until) : null;
  if (!t || Number.isNaN(t.getTime())) return "on hold";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `on hold until ${MONTHS[t.getMonth()]} ${t.getDate()}, ${pad(t.getHours())}:${pad(t.getMinutes())}`;
}

/** The file name of a path, for a notice that must fit a phone. */
export const fileName = (path: string): string => path.split("/").pop() ?? path;

const isFailedRun = (r: RoutineRun): boolean => r.status === "failed";
const isStuckRun = (r: RoutineRun, now = Date.now()): boolean => liveNote(r, now)?.tone === "stuck";

/** What the header's Inbox button counts: open questions plus routines whose latest run failed, both waiting on you, and the PC's unread notifications. */
export function inboxCount(questions: number, runs: RoutineRun[], refused = 0, now = Date.now(), notices = 0): number {
  return questions + refused + notices + runs.filter((r) => isFailedRun(r) || isStuckRun(r, now)).length;
}

/** The button's screen-reader name, which says what the number is made of. A stuck run is one the card shows in red: nothing is running it. */
export function inboxLabel(questions: number, runs: RoutineRun[], refused = 0, now = Date.now(), notices = 0): string {
  const failed = runs.filter(isFailedRun).length;
  const stuck = runs.filter((r) => isStuckRun(r, now)).length;
  const n = (c: number, one: string, many: string) => c > 0 && `${c} ${c === 1 ? one : many}`;
  const parts = [n(questions, "routine question waiting", "routine questions waiting"), n(failed, "failed routine", "failed routines"), n(stuck, "stuck routine", "stuck routines"), n(refused, "routine file em refuses", "routine files em refuses"), n(notices, "unread PC notification", "unread PC notifications")].filter(Boolean);
  return parts.length ? `Inbox, ${parts.join(", ")}` : "Inbox";
}

/** The Run now button: the first tap only asks, so the label says what the next tap does. */
export const runLabel = (asking: boolean): string => (asking ? "Run it?" : "Run now");

/** The Stop button: ending a run kills its running command, so it asks first like Run now. */
export const stopLabel = (asking: boolean): string => (asking ? "Stop it?" : "Stop run");

/**
 * em's one-line answer to a stop, in phone words. A stop that only asks the tick working on the run can take a while to land,
 * and a phone that hears nothing after the tap retaps: the line stays until the run's status actually changes.
 */
export function stopNoteText(line: string): string {
  if (line.includes("stopping run")) return "Stop sent: em asked the check working on this run to kill its step. This line clears when the run ends; if it stays, em is not answering the stop.";
  if (line.includes("stopped run")) return "Stopped: em closed the run.";
  return line;
}

/** The editor's button for a failed run: a saved file only needs the retry, an edited one is saved first. */
export const saveRetryLabel = (unsaved: boolean): string => (unsaved ? "Save and retry" : "Close and retry");

/** The tab title: how many agents and routines need you, if any. */
export const tabTitle = (needsYou: number): string => (needsYou > 0 ? `(${needsYou}) em-pi` : "em-pi");

/** The project a routine belongs to: the folder whose `.em/routines` holds it, else the folder it works in; null for neither. */
export function projectOf(k: Pick<KnownRoutine, "project" | "cwd"> | null | undefined): string | null {
  if (!k) return null;
  if (k.project) return k.project;
  return k.cwd && (k.cwd.startsWith("/") || k.cwd.startsWith("~")) ? k.cwd : null;
}

/** "shop" for /home/me/code/shop, "home" for ~. */
export const projectName = (folder: string): string => (folder === "~" ? "home" : folder.replace(/\/+$/, "").split("/").pop() || folder);

export interface ProjectChip {
  /** "" stands for routines that belong to no project. */
  folder: string;
  name: string;
}

/** What the Inbox can be narrowed to: each project that has a routine, plus "no project" when some have none. Empty unless there is a choice. */
export function projectChips(known: Pick<KnownRoutine, "project" | "cwd">[]): ProjectChip[] {
  const folders = [...new Set(known.map((k) => projectOf(k)).filter((f): f is string => f !== null))];
  const chips = folders.map((folder) => ({ folder, name: projectName(folder) })).sort((a, b) => a.name.localeCompare(b.name));
  const none = known.some((k) => projectOf(k) === null);
  if (chips.length + (none ? 1 : 0) < 2) return [];
  return none ? [...chips, { folder: "", name: "No project" }] : chips;
}

/** Whether a routine shows under the chosen chip (null shows everything). */
export const inProject = (pick: string | null, k: Pick<KnownRoutine, "project" | "cwd"> | null | undefined): boolean => pick === null || (projectOf(k) ?? "") === pick;

/** Sentinel stored when the Inbox project filter is "All" (distinguished from `""`, which selects "No project"). */
export const INBOX_ALL = "*";

/** Resolves a stored Inbox project pick against current chips, falling back to `null` (All) if no chip matches. */
export function validProjectPick(stored: string, chips: readonly ProjectChip[]): string | null {
  return stored !== INBOX_ALL && chips.some((c) => c.folder === stored) ? stored : null;
}

/** Open questions plus failed/stuck routine runs belonging to `pick` (`null` sums every project). */
export function projectAttention(
  pick: string | null,
  openGates: readonly { routine: string }[],
  runs: readonly RoutineRun[],
  known: readonly Pick<KnownRoutine, "name" | "project" | "cwd">[],
  now = Date.now(),
): number {
  const of = (name: string) => known.find((k) => k.name === name);
  const gates = openGates.filter((g) => inProject(pick, of(g.routine))).length;
  const urgent = runs.filter((r) => (isFailedRun(r) || isStuckRun(r, now)) && inProject(pick, of(r.routine))).length;
  return gates + urgent;
}

export interface LiveNote {
  text: string;
  tone: "live" | "stuck" | "idle";
  /** Moving, but far past how long this routine usually takes: worth a look, not yet something to stop. */
  slow?: true;
}

/**
 * What a run marked running is really doing. The engine names the command it is running and holds a lock while a tick works, so:
 * a lock means it is moving; a named command with no lock means the process that ran it is gone; neither means it waits for the
 * next tick (a break, a retry delay).
 */
export function liveNote(r: RoutineRun, now = Date.now(), sched?: Schedule): LiveNote | null {
  if (r.status !== "running") return null;
  const t = r.current ? Date.parse(r.current.since) : NaN;
  const since = Number.isNaN(t) ? "" : ` · started ${agoLabel(t, now)}`;
  // Next to how long this one has run, so a run far past its usual time is seen without opening History.
  const began = Date.parse(r.started);
  const usual = r.usualMs && !Number.isNaN(began) ? ` · run started ${agoLabel(began, now)}, usually takes ${spanLabel(r.usualMs)}` : "";
  // Twice the usual and at least ten minutes over: a two-minute routine at five minutes is noise, an hour-long one at three is not.
  const slow = !!r.usualMs && !Number.isNaN(began) && now - began > 2 * r.usualMs && now - began - r.usualMs > 10 * 60_000;
  if (r.live === true) return { tone: "live", ...(slow ? { slow: true as const } : {}), text: `${r.current ? `Working now on ${r.current.step}${since}` : "Working now, between steps"}${usual}${slow ? ": well past that" : ""}` };
  if (r.current) return { tone: "stuck", text: `Stopped without finishing ${r.current.step}: nothing is running it. Stop run clears it; Retry or Run now starts again.` };
  const waiting = r.steps.find((s) => s.status === "retry" && s.retryAt);
  if (waiting) return { tone: "idle", text: `${limitedNote(waiting) ? "The agent is rate limited" : `${waiting.id} failed`}: em waits and tries ${waiting.id} again at ${clockOf(waiting.retryAt!)}. Nothing to do; Stop run ends it.` };
  const age = Date.parse(r.started);
  if (r.steps.length === 0 && now - age > 15 * 60_000) {
    return { tone: "stuck", text: `Nothing has run in ${agoLabel(age, now).replace(" ago", "")}: no check has picked this run up. Stop run clears it; Run now starts again. If em refuses the file, a red line above says why.` };
  }
  const brk = sched ? breakNote(r, sched, now) : null;
  if (brk) return { tone: "idle", text: `${brk} Nothing to do until then; Stop run ends it.` };
  return { tone: "idle", text: "Nothing is running it at this moment. The next check (every few minutes) carries on, or waits for the schedule's next window." };
}

/** A run that finished but did nothing: every step was skipped, which means each `when` was false (a condition that never matches looks like a healthy "done"). */
export function skippedNote(r: RoutineRun): string | null {
  if (r.status !== "done" || r.steps.length === 0 || r.steps.some((s) => s.status !== "skipped")) return null;
  return "Finished, but every step was skipped: no `when` matched, so nothing ran. Check the conditions in the file, or use Fix with words.";
}

const runRank = (r: RoutineRun, now: number): number => {
  if (r.status === "failed" || r.status === "waiting" || liveNote(r, now)?.tone === "stuck") return 0;
  return r.status === "running" ? 1 : 2;
};

/** Puts failed, stuck and waiting routines at the top, then live running ones, then finished runs (newest first in each group). */
export function sortRuns(runs: RoutineRun[], now = Date.now()): RoutineRun[] {
  return [...runs].sort((a, b) => runRank(a, now) - runRank(b, now) || b.started.localeCompare(a.started));
}

/** Card accent for a routine run that needs the person: red for failed or stuck, amber for waiting. */
export function runCardTone(r: RoutineRun, now = Date.now()): "" | "failed" | "attention" {
  if (r.status === "failed" || liveNote(r, now)?.tone === "stuck") return "failed";
  return r.status === "waiting" ? "attention" : "";
}

/** What the closed Options line says: the choices that differ from the file's defaults, or that there are none. */
export function optionsSummary(options: RoutineOption[]): string {
  const changed = options.filter((o) => o.value !== o.default).map((o) => `${o.label} ${o.value}`);
  return changed.length > 0 ? `Options · ${changed.join(" · ")}` : `Options (${options.length}) · all default`;
}
