// The files most recently written anywhere under a project, for the Explorer's "Newest" chip. Unlike find (explorer-find.ts) it
// walks into `build`, because the file someone is after right after a build is its output (an APK sits six folders down).
// Read-only and bounded: symlinks are never followed and caches that only hold churn are skipped.

import { readdirSync, realpathSync, statSync } from "node:fs";
import { join } from "node:path";

export const NEWEST_LIMIT = 12;
const MAX_VISITED = 30_000;
const SKIP_DIRS = new Set([".git", "node_modules", "target", ".next", ".cache", "__pycache__", ".venv", "venv", ".gradle", ".worktrees", "intermediates", "tmp", "generated"]);

export interface NewestFile {
  path: string;
  name: string;
  size: number;
  mtime: number;
}

export type ExplorerNewestResult = { ok: true; files: NewestFile[]; truncated: boolean } | { ok: false; status: number; error: string };

/**
 * With `query`, only files whose path holds every typed word (any case, any order) count: with other agents writing in the project,
 * the twelve newest are mostly their source edits, and the build output wanted sits below them.
 */
export function newestInProject(root: string, query = ""): ExplorerNewestResult {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  let top: string;
  try {
    top = realpathSync(root);
  } catch {
    return { ok: false, status: 404, error: "Project folder does not exist." };
  }
  // Kept sorted newest first and never longer than the limit, so a project of thousands of files costs one stat each, not a sort.
  const files: NewestFile[] = [];
  let visited = 0;
  let cut = false;
  const queue: string[] = [""];
  for (let rel = queue.shift(); rel !== undefined && !cut; rel = queue.shift()) {
    let dirents;
    try {
      dirents = readdirSync(rel ? join(top, rel) : top, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const d of dirents) {
      if (++visited > MAX_VISITED) {
        cut = true;
        break;
      }
      const path = rel ? `${rel}/${d.name}` : d.name;
      if (d.isDirectory()) {
        if (!SKIP_DIRS.has(d.name)) queue.push(path);
        continue;
      }
      if (!d.isFile()) continue;
      if (words.length > 0) {
        const lower = path.toLowerCase();
        if (!words.every((w) => lower.includes(w))) continue;
      }
      let st;
      try {
        st = statSync(join(top, path));
      } catch {
        continue;
      }
      const mtime = Math.floor(st.mtimeMs);
      if (files.length === NEWEST_LIMIT && mtime <= files[NEWEST_LIMIT - 1]!.mtime) continue;
      const at = files.findIndex((f) => f.mtime < mtime);
      files.splice(at < 0 ? files.length : at, 0, { path, name: d.name, size: st.size, mtime });
      if (files.length > NEWEST_LIMIT) files.pop();
    }
  }
  return { ok: true, files, truncated: cut };
}
