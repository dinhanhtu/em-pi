// Whether a run marked "running" has anything working on it. The engine takes a lock file named after the routine for as long as a
// tick is advancing it (the file holds the tick's pid), so a lock whose process exists means the run is moving; "running" with no
// lock is a run waiting for its next tick (a break, a retry delay), or one whose tick died.

import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { routinesStateDir } from "./gates.ts";
import type { RoutineRun } from "./routine-runs.ts";

const STALE_MS = 6 * 3600_000; // the engine treats an older lock as dead too

/** The engine's file-name rule for routine names (state.rs `file_part`). */
const filePart = (s: string): string => s.replace(/[^A-Za-z0-9\-_@.]/g, "_");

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
