// A looping routine is mid-pass most of the time, so its card had no result to show; this finds the one the pass before ended with.

import { type RoutineRun, routineHistory } from "./routine-runs.ts";

export type RunWithPrevious = RoutineRun & { previous?: { key: string; finished: string | null; result: string }; usualMs?: number; failedInRow?: number };

const LOOK_BACK = 10;
const MIN_SAMPLES = 3;

/** The middle time of the finished runs. A run that asked the person is left out: its time is mostly their reply, so it says nothing about being stuck. */
export function usualMs(history: RoutineRun[]): number | undefined {
  const took = history
    .filter((h) => h.status === "done" && !h.asked)
    .map((h) => Date.parse(h.finished ?? "") - Date.parse(h.started))
    .filter((ms) => ms >= 5_000)
    .sort((a, b) => a - b);
  return took.length >= MIN_SAMPLES ? took[Math.floor(took.length / 2)] : undefined;
}

/** How many of the newest runs failed one after another (history is newest first). Two or more is what is worth saying: one failure is already on the card. */
export function failedInRow(history: RoutineRun[]): number | undefined {
  const n = history.findIndex((h) => h.status !== "failed");
  const streak = n === -1 ? history.length : n;
  return streak >= 2 ? streak : undefined;
}

/** Adds the newest finished run's result to a run that is not finished itself (running, waiting, failed), how long runs usually take to one that is running, and the failure streak to a failed one. Reads files only for those. */
export function withPrevious(runs: RoutineRun[]): RunWithPrevious[] {
  return runs.map((r) => {
    if (r.status === "done") return r;
    const history = routineHistory(r.routine, LOOK_BACK);
    const last = history.find((h) => h.status === "done" && h.result);
    const usual = r.status === "running" ? usualMs(history) : undefined;
    const streak = r.status === "failed" ? failedInRow(history) : undefined;
    return { ...r, ...(last?.result ? { previous: { key: last.key, finished: last.finished, result: last.result } } : {}), ...(usual ? { usualMs: usual } : {}), ...(streak ? { failedInRow: streak } : {}) };
  });
}
