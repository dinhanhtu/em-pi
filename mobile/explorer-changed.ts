// Which files under a pane's project folder git reports as changed, so the Explorer can mark what an agent touched.
// Read-only: git runs with optional locks off (see git-run.ts) and a folder outside a repository has nothing changed.

import { git } from "./git-run.ts";

/** Paths from `git status --porcelain=v1 -z` that lie under `prefix` (the folder's place in the repository), relative to that folder. A new folder git did not open ends in "/". */
export function parseChanged(out: string, prefix: string): string[] {
  const parts = out.split("\0");
  const paths: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const rec = parts[i]!;
    if (rec.length < 4) continue;
    const status = rec.slice(0, 2);
    const path = rec.slice(3);
    // A rename or copy is followed by the old name as its own record, which is not a file that is there now.
    if (status[0] === "R" || status[0] === "C") i++;
    if (status.includes("D") && !status.includes("?")) continue;
    if (path.startsWith(prefix)) paths.push(path.slice(prefix.length));
  }
  return paths;
}

export async function changedInFolder(cwd: string): Promise<string[]> {
  const [status, where] = await Promise.all([
    git(cwd, ["status", "--porcelain=v1", "-z", "--untracked-files=normal", "--", "."]),
    git(cwd, ["rev-parse", "--show-prefix"]),
  ]);
  return status.ok && where.ok ? parseChanged(status.out, where.out.trim()) : [];
}

const MAX_DIFF = 60_000;
const DIFF_ARGS = ["diff", "--no-color", "--no-ext-diff", "--no-textconv"];

/** One file's change against the last commit (staged and not), or the whole file as added when git does not track it yet. `file` is the real path the caller already checked lies inside `cwd`. */
export async function fileChange(cwd: string, relPath: string, file: string): Promise<{ ok: true; diff: string; truncated: boolean } | { ok: false; error: string }> {
  const tracked = await git(cwd, ["ls-files", "--error-unmatch", "--", relPath]);
  const r = tracked.ok ? await git(cwd, [...DIFF_ARGS, "HEAD", "--", relPath]) : await git(cwd, [...DIFF_ARGS, "--no-index", "--", "/dev/null", file]);
  // --no-index exits 1 when the files differ.
  if (!r.ok && !(!tracked.ok && r.out)) return { ok: false, error: r.err.slice(0, 300) || "git diff failed." };
  return { ok: true, diff: r.out.slice(0, MAX_DIFF), truncated: r.out.length > MAX_DIFF };
}
