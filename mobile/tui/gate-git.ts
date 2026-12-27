// Under a "commit and push?" question: where the routine's project stands in git, and its changed files, as the phone's GateGit shows
// them, so the answer is not given blind. A digit opens one file's change in the diff screen.

import { gitLabel } from "../web/src/logic.ts";
import type { Pane } from "../web/src/types.ts";
import { clip } from "./term.ts";
import { t } from "./theme.ts";

export type GateGit = NonNullable<Pane["git"]> & { files: { path: string; letter: string }[] };

/** The most files a digit can open. */
export const GATE_FILES = 9;

export const gateGitPath = (routine: string): string => `/api/routines/${encodeURIComponent(routine)}/git`;
export const gateDiffPath = (routine: string, path: string): string => `${gateGitPath(routine)}/diff?path=${encodeURIComponent(path)}`;

/** The branch line, then a numbered row per file; no rows when the folder is no repository. */
export function gateGitRows(git: GateGit | null, w: number): string[] {
  const label = gitLabel(git);
  if (!git || !label) return [];
  const shown = git.files.slice(0, GATE_FILES);
  const rows = shown.map((f, i) => clip(`  ${t.cyan(String(i + 1))} ${t.yellow(f.letter)} ${t.fg(f.path)}`, w));
  const more = git.changed - shown.length;
  return [t.muted(`Project now: ${label}`), ...rows, ...(more > 0 ? [t.muted(`  and ${more} more`)] : [])];
}

/** What the digit `k` opens, or null when it is no file of this list. */
export function gateFileAt(git: GateGit | null, k: string): string | null {
  if (!/^[1-9]$/.test(k)) return null;
  return git?.files[Number(k) - 1]?.path ?? null;
}
