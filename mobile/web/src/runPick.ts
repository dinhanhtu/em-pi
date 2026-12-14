// A routine's History holds one row per run, and each run keeps its own Flow and Time open or closed. A run is new
// every time the routine fires, so reading the newest one's Time meant tapping it open again on every run (24 of the
// usage log's three days of taps were *Time*, on a phone with three routines). The last choice made on any run of a
// routine is what a run not yet touched on this phone starts as.

export type RunPart = "flow" | "time";

type Store = Pick<Storage, "getItem" | "setItem">;

const lastKey = (routine: string, part: RunPart) => `em-pi.inbox.${routine}.run-last.${part}`;

/** Whether a run this phone has not opened yet starts with `part` open: what the last run of this routine was left at. */
export function inheritedPick(routine: string, part: RunPart, store?: Store): boolean {
  try {
    return (store ?? localStorage).getItem(lastKey(routine, part)) === "1";
  } catch {
    return false;
  }
}

/** Remembers what a run's `part` was just set to, for the runs that come after it. */
export function rememberPick(routine: string, part: RunPart, open: boolean, store?: Store): void {
  try {
    (store ?? localStorage).setItem(lastKey(routine, part), open ? "1" : "0");
  } catch {}
}
