import type { PlanStep, RoutineRun } from "./types.ts";

export type FlowState = "plan" | "todo" | "running" | "done" | "failed" | "waiting" | "retry" | "skipped" | "";

export interface FlowNode {
  key: string;
  id: string;
  kind: string;
  /** Limits worth a glance: "30m · 2 retries · carries on". */
  facts: string;
  what: string;
  depth: number;
  /** Why a failed step failed. */
  error?: string;
  /** "plan" with no run to colour it; "" for a loop body step the run did not list on its own. */
  state: FlowState;
}

export const FLOW_MARK: Record<FlowState, string> = { plan: "○", todo: "○", running: "●", done: "✓", failed: "✗", waiting: "…", retry: "↻", skipped: "–", "": "·" };

const STATE_OF: Record<string, FlowState> = { done: "done", ok: "done", failed: "failed", skipped: "skipped", retry: "retry", waiting: "waiting", running: "running", pending: "running" };

/** A step the run began has something it may have printed; one it never reached, or a plain plan, has not. */
export const hasOutput = (s: FlowState): boolean => s === "running" || s === "done" || s === "failed" || s === "waiting" || s === "retry";

/** The plan as a chain of nodes, coloured by a run when given: what ran, what is running now, what failed, and what the run never reached. A loop's body follows it, one level in. */
export function flowNodes(plan: PlanStep[] | undefined, run?: RoutineRun | null, running?: string, depth = 0): FlowNode[] {
  return (plan ?? []).flatMap((s, i) => {
    const entry = run?.steps.find((x) => x.id === s.id);
    const state: FlowState = !run ? "plan" : running === s.id ? "running" : entry ? (STATE_OF[entry.status] ?? "") : depth === 0 ? "todo" : "";
    const facts = [s.timeout, s.retries ? `${s.retries} ${s.retries === 1 ? "retry" : "retries"}` : "", s.on_error ? "carries on" : "", entry?.items !== undefined ? `${entry.items} ${entry.items === 1 ? "item" : "items"}` : ""].filter(Boolean).join(" · ");
    return [{ key: `${depth}:${i}:${s.id}`, id: s.id, kind: s.kind, facts, what: s.what, depth, state, ...(state === "failed" && entry?.error ? { error: entry.error } : {}) }, ...flowNodes(s.steps, run, running, depth + 1)];
  });
}
