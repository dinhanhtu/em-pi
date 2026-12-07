// Pure helpers for the routine cards in the Inbox: no DOM, unit-testable with bun.

import { agoLabel } from "./logic.ts";
import type { KnownRoutine, PlanStep, RoutineRun, RoutineStep } from "./types.ts";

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

/** "failed at scan · 12m ago", "waiting for you at pick · 2h ago", "done · 3d ago". */
export function runLine(r: RoutineRun, now = Date.now()): string {
  const at = stepOfNote(r);
  const t = Date.parse(r.finished ?? r.started);
  const when = Number.isNaN(t) ? "" : ` · ${agoLabel(t, now)}`;
  const word = WORD[r.status];
  const task = r.task ? ` · task ${r.task.index}/${r.task.total}${r.task.label ? `: ${r.task.label}` : ""}` : "";
  return `${at ? `${word} at ${at}` : word}${task}${when}`;
}

/** "scan: done · 3 items", "pick: waiting", "fetch: failed · auth: the login was refused". */
export function stepLine(s: RoutineStep): string {
  const items = s.items === undefined ? "" : ` · ${s.items} ${s.items === 1 ? "item" : "items"}`;
  return `${s.id}: ${s.status}${items}${s.error ? ` · ${s.error}` : ""}`;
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

/** What the header's Inbox button counts: open questions plus routines whose latest run failed, both waiting on you. */
export const inboxCount = (questions: number, runs: RoutineRun[]): number => questions + runs.filter((r) => r.status === "failed").length;

/** The button's screen-reader name, which says what the number is made of. */
export function inboxLabel(questions: number, runs: RoutineRun[]): string {
  const failed = inboxCount(0, runs);
  const parts = [questions > 0 && `${questions} routine question${questions === 1 ? "" : "s"} waiting`, failed > 0 && `${failed} failed routine${failed === 1 ? "" : "s"}`].filter(Boolean);
  return parts.length ? `Inbox, ${parts.join(", ")}` : "Inbox";
}

/** The Run now button: the first tap only asks, so the label says what the next tap does. */
export const runLabel = (asking: boolean): string => (asking ? "Run it?" : "Run now");

/** The Stop button: ending a run kills its running command, so it asks first like Run now. */
export const stopLabel = (asking: boolean): string => (asking ? "Stop it?" : "Stop run");

/** The tab title: how many agents and routines need you, if any. */
export const tabTitle = (needsYou: number): string => (needsYou > 0 ? `(${needsYou}) em-pi` : "em-pi");
