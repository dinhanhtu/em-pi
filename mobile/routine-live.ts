// Whether a run marked "running" has anything working on it. The engine takes a lock file named after the routine for as long as a
// tick is advancing it (the file holds the tick's pid), so a lock whose process exists means the run is moving; "running" with no
// lock is a run waiting for its next tick (a break, a retry delay), or one whose tick died.

import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { routinesStateDir } from "./gates.ts";
import type { RoutineRun } from "./routine-runs.ts";

const STALE_MS = 6 * 3600_000; // the engine treats an older lock as dead too

/** The engine's file-name rule for routine names (state.rs `file_part`). */
export const filePart = (s: string): string => s.replace(/[^A-Za-z0-9\-_@.]/g, "_");

/** The engine's stop-request file (state.rs `request_stop`): a live tick polls it between steps and inside a running command, and clears it when a tick next starts. */
export const stopRequestPath = (routine: string): string => join(routinesStateDir(), "stops", filePart(routine));

export function lockHeld(routine: string, now = Date.now()): boolean {
  const path = join(routinesStateDir(), "locks", `${filePart(routine)}.lock`);
  try {
    if (now - statSync(path).mtimeMs > STALE_MS) return false;
    const pid = Number.parseInt(readFileSync(path, "utf8").trim(), 10);
    return Number.isFinite(pid) ? existsSync(`/proc/${pid}`) : true;
  } catch {
    return false;
  }
}

export const withLive = (r: RoutineRun): RoutineRun => (r.status === "running" ? { ...r, live: lockHeld(r.routine) } : r);

const NO_STEP_MS = 15 * 60_000;

/** A run marked running that nothing is advancing: it names a command but no lock is held (the tick that ran it died), or no tick has started a single step for a quarter of an hour. The card says the same (`liveNote` in the web code). */
export const isStuck = (r: RoutineRun, now = Date.now()): boolean =>
  r.status === "running" && r.live === false && (r.current !== undefined || (r.steps.length === 0 && now - Date.parse(r.started) > NO_STEP_MS));
