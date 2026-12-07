import { stepGroups, stepLine } from "../routineLogic.ts";
import type { RoutineStep } from "../types.ts";

/** The steps of a run: each one that did something on its own line, the skipped ones named together on the last. */
export function StepList({ steps, running }: { steps: RoutineStep[]; running?: string }) {
  const { ran, skipped } = stepGroups(steps);
  return (
    <ul>
      {running && <li>{running}: running now</li>}
      {ran.map((s) => <li key={s.id} className={s.status === "failed" ? "error" : undefined}>{stepLine(s)}</li>)}
      {skipped.length > 0 && <li>skipped: {skipped.join(", ")}</li>}
    </ul>
  );
}
