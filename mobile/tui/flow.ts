// A routine's plan as the phone's Flow draws it (a chain of steps coloured by the latest run), one or two text lines a step. The colouring
// comes from the phone's own routineFlow.ts, so a step is never done here and failed there.

import { FLOW_MARK, flowNodes, type FlowState } from "../web/src/routineFlow.ts";
import type { KnownRoutine, RoutineRun } from "../web/src/types.ts";
import { c, clip } from "./term.ts";

const paint = (s: FlowState, text: string): string =>
  s === "done" ? c.green(text) : s === "failed" ? c.red(text) : s === "running" ? c.yellow(text) : s === "waiting" || s === "retry" ? c.cyan(text) : s === "todo" || s === "skipped" || s === "" ? c.dim(text) : text;

/** A heading, then a line per step (a loop's body indented under it) with what it does and why a failed one failed. */
export function flowLines(name: string, plan: KnownRoutine["plan"], run: RoutineRun | undefined, w: number): string[] {
  const nodes = flowNodes(plan, run);
  if (nodes.length === 0) return [c.bold(name), c.dim("This routine has no plan to draw.")];
  const out = [`${c.bold(name)} ${c.dim(run ? `· latest run ${run.status}` : "· not run yet")}`, ""];
  for (const n of nodes) {
    const pad = "  ".repeat(n.depth);
    const state = n.state && n.state !== "plan" ? (n.state === "todo" ? "not reached" : n.state) : "";
    out.push(clip(`${pad}${paint(n.state, FLOW_MARK[n.state])} ${c.bold(n.id)} ${c.dim([n.kind, state, n.facts].filter(Boolean).join(" · "))}`, w));
    if (n.what) out.push(clip(`${pad}  ${c.dim(n.what)}`, w));
    if (n.error) out.push(clip(`${pad}  ${c.red(n.error)}`, w));
  }
  return out;
}
