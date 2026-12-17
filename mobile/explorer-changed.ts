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
