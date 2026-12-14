import type { RoutineRun } from "./types.ts";

/** What a routine that keeps failing is told: a failure repeated on every scheduled run (a service that is down) is not worth another try until the cause is gone, and Pause, offered beside the note, is the way to stop them. Nothing once it is held, or while the newest run is not a failure. */
export function streakNote(r: Pick<RoutineRun, "status" | "failedInRow">, held: boolean): string | null {
  if (held || r.status !== "failed" || !r.failedInRow || r.failedInRow < 2) return null;
  return `The last ${r.failedInRow} runs all failed. Pausing holds the routine until you resume it.`;
}
