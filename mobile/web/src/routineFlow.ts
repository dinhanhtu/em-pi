import { spanLabel } from "./routineLogic.ts";
import type { PlanStep, RoutineRun, RoutineStep } from "./types.ts";

export type FlowState = "plan" | "todo" | "running" | "done" | "failed" | "waiting" | "retry" | "skipped" | "";

export interface FlowNode {
  key: string;
  id: string;
  kind: string;
  /** Limits and results worth a glance: "30m · 2 retries · 3 items · took 4m". */
  facts: string;
  what: string;
  depth: number;
  /** Why a failed step failed. */
  error?: string;
  /** The ids the run recorded for it: one, or one per pass of a loop body step. */
  ids: string[];
  /** The earliest start (ms since the epoch) and the latest end of what the run recorded for it, when known; an end is missing while it still runs. */
  began?: number;
  ended?: number;
  /** "plan" with no run to colour it; "" for a loop body step the run did not list on its own. */
  state: FlowState;
}

export const FLOW_MARK: Record<FlowState, string> = { plan: "○", todo: "○", running: "●", done: "✓", failed: "✗", waiting: "…", retry: "↻", skipped: "–", "": "·" };

const STATE_OF: Record<string, FlowState> = { done: "done", ok: "done", failed: "failed", skipped: "skipped", retry: "retry", waiting: "waiting", running: "running", pending: "running" };

/** Worst first: a loop body step that failed on one pass is failed, whatever the other passes did. */
const WORST: FlowState[] = ["failed", "running", "waiting", "retry", "done", "skipped"];

/** A step has something it may have printed once the run began it; one it never reached, or a plain plan, has not. */
export const hasOutput = (s: FlowState): boolean => s === "running" || s === "done" || s === "failed" || s === "waiting" || s === "retry";

/** The agent sessions that ran a step: a session names its steps as `fix#0/implement`, or `implement, report` when a routine shares one session between steps. */
export const sessionsFor = <T extends { step: string }>(ids: string[], sessions: T[]): T[] => sessions.filter((s) => s.step.split(", ").some((p) => ids.includes(p)));

/** What the run recorded for a plan step: its own entry, or for a loop body step one entry per pass (`fix#0/review`, `fix#1/review`, …). */
function recorded(run: RoutineRun, id: string, parent?: string): RoutineStep[] {
  if (!parent) return run.steps.filter((x) => x.id === id);
  const tail = `/${id}`;
  return run.steps.filter((x) => x.id.startsWith(`${parent}#`) && x.id.endsWith(tail) && /^\d+$/.test(x.id.slice(parent.length + 1, x.id.length - tail.length)));
}

/** The plan as a chain of nodes, coloured by a run when given: what ran, what is running now, what failed, and what the run never reached. A loop's body follows it, one level in, summed over its passes. */
export function flowNodes(plan: PlanStep[] | undefined, run?: RoutineRun | null, running?: string, depth = 0, parent?: string): FlowNode[] {
  return (plan ?? []).flatMap((s, i) => {
    const entries = run ? recorded(run, s.id, parent) : [];
    const states = entries.map((e) => STATE_OF[e.status] ?? "");
    const worst = WORST.find((w) => states.includes(w)) ?? "";
    // The engine names the running command `fix/implement` for a body step, or just `scan`.
    const live = running !== undefined && (running === s.id || (parent !== undefined && running === `${parent}/${s.id}`));
    const state: FlowState = !run ? "plan" : live ? "running" : entries.length ? worst : depth === 0 ? "todo" : "";
    const items = entries.length === 1 ? entries[0]!.items : undefined;
    const took = entries.reduce((sum, e) => sum + (e.took ?? 0), 0);
    const facts = [
      s.timeout,
      s.retries ? `${s.retries} ${s.retries === 1 ? "retry" : "retries"}` : "",
      s.on_error ? "carries on" : "",
      items !== undefined ? `${items} ${items === 1 ? "item" : "items"}` : "",
      parent && entries.length > 1 ? `${entries.length} passes` : "",
      took >= 5_000 ? `took ${spanLabel(took)}` : "",
    ].filter(Boolean).join(" · ");
    const began = entries.reduce<number | undefined>((m, e) => (e.began === undefined ? m : Math.min(m ?? e.began, e.began)), undefined);
    const ended = entries.length > 0 && entries.every((e) => e.began !== undefined && e.took !== undefined) ? Math.max(...entries.map((e) => e.began! + e.took!)) : undefined;
    const failed = entries.find((e) => (STATE_OF[e.status] ?? "") === "failed" && e.error);
    return [{ key: `${depth}:${i}:${s.id}`, id: s.id, kind: s.kind, facts, what: s.what, depth, state, ids: entries.map((e) => e.id), ...(began !== undefined ? { began } : {}), ...(ended !== undefined ? { ended } : {}), ...(state === "failed" && failed?.error ? { error: failed.error } : {}) }, ...flowNodes(s.steps, run, running, depth + 1, s.id)];
  });
}

export interface Bar {
  key: string;
  id: string;
  depth: number;
  state: FlowState;
  /** Percent of the run's span where the bar starts, and how wide it is (never invisible). */
  left: number;
  width: number;
  /** "4m" from first start to last end; empty for a step with no end yet. */
  label: string;
}

/** The steps that began, as bars along the run's own time: where the minutes went, and what overlapped nothing. A step still running reaches to `now`, or to where the run ended. */
export function timelineBars(nodes: FlowNode[], run: RoutineRun, now = Date.now()): Bar[] {
  const start = Date.parse(run.started);
  const end = Math.max(run.finished ? Date.parse(run.finished) : now, ...nodes.map((n) => n.ended ?? 0));
  const span = Math.max(1_000, end - start);
  if (!Number.isFinite(start)) return [];
  return nodes.flatMap((n): Bar[] => {
    if (n.began === undefined) return [];
    const stop = n.ended ?? end;
    const left = Math.min(99, Math.max(0, ((n.began - start) / span) * 100));
    return [{ key: n.key, id: n.id, depth: n.depth, state: n.state, left, width: Math.min(100 - left, Math.max(1.5, ((stop - n.began) / span) * 100)), label: n.ended === undefined ? "" : spanLabel(n.ended - n.began) }];
  });
}
