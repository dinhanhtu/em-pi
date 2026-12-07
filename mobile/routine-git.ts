// Where a routine's project stands in git (branch, uncommitted count, ahead/behind), so a "commit and push?" question can say
// what is about to be committed. Only the folder a listed routine works in is read, never one the request names.

import { type PaneGit, paneGits } from "./pane-git.ts";
import { type KnownRoutine, knownRoutines } from "./routine-known.ts";

/** The folder a routine works in: its project, else an absolute folder it names for its commands. */
export function routineFolder(k: Pick<KnownRoutine, "project" | "cwd">): string | null {
  return k.project ?? (k.cwd?.startsWith("/") ? k.cwd : null);
}

/** The state of the routine's folder; null for an unknown routine, one with no folder, no repository, or while the first read runs. */
export async function routineGit(name: string, list: () => Promise<{ routines: KnownRoutine[] }> = knownRoutines, reader = paneGits()): Promise<PaneGit | null> {
  const k = (await list()).routines.find((r) => r.name === name);
  const folder = k && routineFolder(k);
  return folder ? reader.of(folder) : null;
}
