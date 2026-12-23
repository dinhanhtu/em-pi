// One changed file's diff from the Git screen, coloured by line as the phone's GitDiff does, and the cursor that chooses the file.

import type { GitPick } from "./git.ts";
import { clip } from "./term.ts";
import { t } from "./theme.ts";

export interface GitDiffBody {
  path: string;
  staged: boolean;
  diff: string;
  truncated: boolean;
}

/** The route the phone's file row reads for this pick (`staged` reads against HEAD, the rest against the index). */
export function diffPath(id: string, p: GitPick): string {
  return `/api/panes/${encodeURIComponent(id)}/git/diff?path=${encodeURIComponent(p.path)}&staged=${p.staged ? 1 : 0}`;
}

/** The diff's lines: added green, removed red, hunk headers cyan, the rest plain; the same split as the phone's `add`/`del`/`hunk`. */
export function diffLines(d: GitDiffBody, w: number): string[] {
  if (!d.diff) return [t.muted("No textual changes.")];
  const rows = d.diff.replace(/\n$/, "").split("\n").map((line) => {
    const body = clip(line, w);
    if (line.startsWith("+") && !line.startsWith("+++")) return t.green(body);
    if (line.startsWith("-") && !line.startsWith("---")) return t.red(body);
    if (line.startsWith("@@")) return t.cyan(body);
    return t.soft(body);
  });
  return d.truncated ? [...rows, t.cyan("… cut here; the rest is in the terminal.")] : rows;
}

/** Where the file cursor goes for a key, or null when the key is not a cursor key. `g`/`G` are the first and last file. */
export function moveGitSel(sel: number, count: number, k: string, page: number): number | null {
  const half = Math.max(1, Math.floor(page / 2));
  const to = (n: number) => Math.min(Math.max(0, n), Math.max(0, count - 1));
  if (k === "up" || k === "k") return to(sel - 1);
  if (k === "down" || k === "j") return to(sel + 1);
  if (k === "pgup") return to(sel - page);
  if (k === "pgdn") return to(sel + page);
  if (k === "ctrl-u") return to(sel - half);
  if (k === "ctrl-d") return to(sel + half);
  if (k === "g") return 0;
  if (k === "G") return to(count - 1);
  return null;
}

/** The first line to show so that `line` is on screen; the first file keeps the branch lines above it in view. */
export function followLine(line: number, first: number, from: number, view: number): number {
  if (line === first) return 0;
  if (line < from) return line;
  return line >= from + view ? line - view + 1 : from;
}
