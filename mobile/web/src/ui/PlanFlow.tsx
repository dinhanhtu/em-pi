import { FLOW_MARK, flowNodes } from "../routineFlow.ts";
import type { KnownRoutine, RoutineRun } from "../types.ts";

/** A routine's plan as a vertical chain of steps; with a run, each step shows how that run went (done, running now, failed, not reached). */
export function PlanFlow({ plan, run, running }: { plan: KnownRoutine["plan"]; run?: RoutineRun | null; running?: string }) {
  return (
    <ol className="flow">
      {flowNodes(plan, run, running).map((n) => (
        <li key={n.key} className={`flow-node ${n.state || "none"}`} style={{ marginInlineStart: n.depth * 16 }}>
          <span className="flow-mark" aria-hidden="true">{FLOW_MARK[n.state]}</span>
          <div className="flow-body">
            <div><b>{n.id}</b> <span className="flow-kind">{n.kind}</span>{n.state && n.state !== "plan" && <span className="flow-state"> · {n.state === "todo" ? "not reached" : n.state}</span>}</div>
            {n.facts && <div className="sub">{n.facts}</div>}
            {n.what && <div className="flow-what">{n.what}</div>}
          </div>
        </li>
      ))}
    </ol>
  );
}
