import { flowNodes, timelineBars } from "../routineFlow.ts";
import type { KnownRoutine, RoutineRun } from "../types.ts";

/** Each step of a run as a bar along the run's own time, so the long ones stand out; a loop's body steps are summed over their passes. */
export function PlanTimeline({ plan, run, running }: { plan: KnownRoutine["plan"]; run: RoutineRun; running?: string }) {
  const bars = timelineBars(flowNodes(plan, run, running), run);
  if (bars.length === 0) return <div className="sub">No step has started yet.</div>;
  return (
    <ul className="timeline">
      {bars.map((b) => (
        <li key={b.key} style={{ paddingInlineStart: b.depth * 12 }}>
          <div className="sub">{[b.id, b.state, b.label].filter(Boolean).join(" · ")}</div>
          <div className="tl-track" aria-hidden="true"><div className={`tl-bar ${b.state || "none"}`} style={{ left: `${b.left}%`, width: `${b.width}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
