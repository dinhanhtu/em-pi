// A looping routine is mid-pass most of the time, so its card had no result to show; this finds the one the pass before ended with.

import { type RoutineRun, routineHistory } from "./routine-runs.ts";

export type RunWithPrevious = RoutineRun & { previous?: { key: string; finished: string | null; result: string } };

const LOOK_BACK = 6;

/** Adds the newest finished run's result to a run that is not finished itself (running, waiting, failed). Reads files only for those. */
export function withPrevious(runs: RoutineRun[]): RunWithPrevious[] {
  return runs.map((r) => {
    if (r.status === "done") return r;
    const last = routineHistory(r.routine, LOOK_BACK).find((h) => h.status === "done" && h.result);
    return last?.result ? { ...r, previous: { key: last.key, finished: last.finished, result: last.result } } : r;
  });
}
