// The branch and the uncommitted count of each pane's folder, for the Panes list. A git call per pane on every poll would be
// a lot of processes, so a folder is read in the background, at most once per TTL, and the list shows the last answer.

import { readStatusQuick } from "./git-run.ts";
import type { GitStatus } from "./git-status.ts";

export interface PaneGit {
  /** null on a detached HEAD. */
  branch: string | null;
  /** The commit HEAD is on (short), for a detached HEAD. */
  head: string | null;
  /** Tracked files with a change, staged or not. Untracked files are not counted: finding them reads the whole tree. */
  changed: number;
  ahead: number;
  behind: number;
}

export interface PaneGitReader {
  /** What is known about the folder now (null while it is first being read, or when it is no repository); starts a read when stale. */
  of(cwd: string, now?: number): PaneGit | null;
  /** Forgets the folders no pane is in any more. */
  keepOnly(cwds: Set<string>): void;
}

const TTL_MS = 20_000;

export function paneGitReader(read: (cwd: string) => Promise<GitStatus | null>, ttl = TTL_MS): PaneGitReader {
  const known = new Map<string, { at: number; value: PaneGit | null; reading: boolean }>();
  return {
    of(cwd, now = Date.now()) {
      let e = known.get(cwd);
      if (!e) known.set(cwd, (e = { at: 0, value: null, reading: false }));
      if (!e.reading && now - e.at >= ttl) {
        e.reading = true;
        const entry = e;
        read(cwd)
          .then((s) => (entry.value = s ? { branch: s.branch, head: s.head, changed: s.files.length, ahead: s.ahead, behind: s.behind } : null))
          .catch(() => (entry.value = null))
          .finally(() => {
            entry.reading = false;
            entry.at = Date.now();
          });
      }
      return e.value;
    },
    keepOnly(cwds) {
      for (const k of known.keys()) if (!cwds.has(k)) known.delete(k);
    },
  };
}

let shared: PaneGitReader | null = null;
export const paneGits = () => (shared ??= paneGitReader(readStatusQuick));
