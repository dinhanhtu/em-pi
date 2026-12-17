// Find a file or folder by name anywhere under a project, for the Explorer's "elsewhere in the project" results.
// Read-only and bounded: symlinks are never followed (so nothing outside the project is reached) and build output is skipped.

import { readdirSync, realpathSync } from "node:fs";
import { join } from "node:path";

export const FIND_LIMIT = 40;
const MAX_VISITED = 20_000;
const MAX_CANDIDATES = 400;
const SKIP_DIRS = new Set([".git", "node_modules", "target", "dist", "build", ".next", ".cache", "__pycache__", ".venv", "venv", ".gradle"]);

export interface FoundEntry {
  path: string;
  name: string;
  kind: "dir" | "file";
}

export type ExplorerFindResult = { ok: true; matches: FoundEntry[]; truncated: boolean } | { ok: false; status: number; error: string };

/** Entries whose path holds every typed word (any case, any order); names that hold them all come first, then the shallower path. */
export function findInProject(root: string, query: string): ExplorerFindResult {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { ok: false, status: 400, error: "Type something to find." };
  let top: string;
  try {
    top = realpathSync(root);
  } catch {
    return { ok: false, status: 404, error: "Project folder does not exist." };
  }
  const found: (FoundEntry & { byName: boolean; depth: number })[] = [];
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
      if (++visited > MAX_VISITED || found.length >= MAX_CANDIDATES) {
        cut = true;
        break;
      }
      const dir = d.isDirectory();
      if (!dir && !d.isFile()) continue;
      const path = rel ? `${rel}/${d.name}` : d.name;
      const lower = path.toLowerCase();
      if (words.every((w) => lower.includes(w))) {
        const name = d.name.toLowerCase();
        found.push({ path, name: d.name, kind: dir ? "dir" : "file", byName: words.every((w) => name.includes(w)), depth: path.split("/").length });
      }
      if (dir && !SKIP_DIRS.has(d.name)) queue.push(path);
    }
  }
  found.sort((a, b) => Number(b.byName) - Number(a.byName) || a.depth - b.depth || a.path.localeCompare(b.path));
  return { ok: true, matches: found.slice(0, FIND_LIMIT).map(({ path, name, kind }) => ({ path, name, kind })), truncated: cut || found.length > FIND_LIMIT };
}
