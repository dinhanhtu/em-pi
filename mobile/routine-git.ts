// Where a routine's project stands in git (branch, what is uncommitted, ahead/behind), so a "commit and push?" question can say
// what is about to be committed. Only the folder a listed routine works in is read, never one the request names.

import { fileDiff } from "./git-ops.ts";
import { git, readStatus } from "./git-run.ts";
import type { GitStatus } from "./git-status.ts";
import { type KnownRoutine, knownRoutines } from "./routine-known.ts";

export interface RoutineGit {
  branch: string | null;
  head: string | null;
  /** Every file with a change, staged, unstaged or new: a commit of everything takes them all. */
  changed: number;
  ahead: number;
  behind: number;
  /** The first few, as `{path, letter}` with git's status letter (`?` for a new file). */
  files: { path: string; letter: string }[];
  /** The project's GitHub page (`https://github.com/owner/repo`), so a commit or CI run a result names can be opened; null for any other host. */
  remote: string | null;
}

const SHOWN = 12;
const MEMO_MS = 5_000;
const memo = new Map<string, { at: number; value: Promise<RoutineGit | null> }>();

/** The folder a routine works in: its project, else an absolute folder it names for its commands. */
export function routineFolder(k: Pick<KnownRoutine, "project" | "cwd">): string | null {
  return k.project ?? (k.cwd?.startsWith("/") ? k.cwd : null);
}

/** `git@github.com:o/r.git`, `ssh://git@github.com/o/r` and `https://github.com/o/r.git` all become `https://github.com/o/r`. */
export function webRemote(url: string): string | null {
  const m = /^(?:git@github\.com:|ssh:\/\/git@github\.com\/|https:\/\/(?:[\w.-]+@)?github\.com\/)([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(url.trim());
  return m ? `https://github.com/${m[1]}/${m[2]}` : null;
}

const readRemote = async (folder: string): Promise<string | null> => {
  const r = await git(folder, ["remote", "get-url", "origin"], 5000);
  return r.ok ? webRemote(r.out) : null;
};

const shape = (s: GitStatus, remote: string | null): RoutineGit => ({
  branch: s.branch,
  head: s.head,
  changed: s.files.length,
  ahead: s.ahead,
  behind: s.behind,
  files: s.files.slice(0, SHOWN).map((f) => ({ path: f.path, letter: f.untracked ? "?" : f.worktree !== "." ? f.worktree : f.index })),
  remote,
});

/** The state of the routine's folder; null for an unknown routine, one with no folder, or no repository. Read at most every 5 s per folder. */
export async function routineGit(
  name: string,
  list: () => Promise<{ routines: KnownRoutine[] }> = knownRoutines,
  read: (folder: string) => Promise<GitStatus | null> = readStatus,
  now = Date.now(),
  remote: (folder: string) => Promise<string | null> = readRemote,
): Promise<RoutineGit | null> {
  const k = (await list()).routines.find((r) => r.name === name);
  const folder = k && routineFolder(k);
  if (!folder) return null;
  const hit = memo.get(folder);
  if (hit && now - hit.at < MEMO_MS) return hit.value;
  const value = Promise.all([read(folder), remote(folder)]).then(([s, r]) => (s ? shape(s, r) : null), () => null);
  memo.set(folder, { at: now, value });
  return value;
}

/** One changed file of the routine's project against HEAD; null when the routine has no folder, or the file has no change any more. */
export async function routineDiff(
  name: string,
  path: string,
  list: () => Promise<{ routines: KnownRoutine[] }> = knownRoutines,
  read: (folder: string) => Promise<GitStatus | null> = readStatus,
): Promise<{ diff: string; truncated: boolean } | null> {
  const k = (await list()).routines.find((r) => r.name === name);
  const folder = k && routineFolder(k);
  const status = folder ? await read(folder) : null;
  if (!folder || !status) return null;
  const d = await fileDiff(folder, status, path, "head");
  return d.ok ? { diff: d.diff, truncated: d.truncated } : null;
}
