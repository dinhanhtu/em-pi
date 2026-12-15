// What the Console view offers to put in a command: the files changed or made lately in the project, and a file sent from the phone.

import { chmodSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { git } from "./git-run.ts";
import { purge, uploadDir } from "./uploads.ts";

export const MAX_FILE_BYTES = 50 * 1024 * 1024;
const SHOWN = 25;
const SCAN_LIMIT = 6000;
const SKIP = new Set([".git", "node_modules", "target", "dist", "build", ".venv", "__pycache__"]);

export interface RecentFile {
  path: string;
  mtime: number;
  size: number;
}

/** Files git knows (tracked, or new and not ignored), else a shallow walk of the folder; paths are relative to it. */
async function candidates(cwd: string): Promise<string[]> {
  const ran = await git(cwd, ["ls-files", "-z", "--cached", "--others", "--exclude-standard"]);
  if (ran.ok) return ran.out.split("\0").filter(Boolean).slice(0, SCAN_LIMIT);
  const found: string[] = [];
  const walk = (rel: string, depth: number) => {
    for (const e of readdirSync(join(cwd, rel), { withFileTypes: true })) {
      if (found.length >= SCAN_LIMIT || (e.name.startsWith(".") && e.isDirectory()) || SKIP.has(e.name)) continue;
      const next = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) depth < 3 && walk(next, depth + 1);
      else if (e.isFile()) found.push(next);
    }
  };
  try {
    walk("", 0);
  } catch {}
  return found;
}

export async function recentFiles(cwd: string): Promise<RecentFile[]> {
  const files: RecentFile[] = [];
  for (const path of await candidates(cwd)) {
    try {
      const s = statSync(join(cwd, path));
      if (s.isFile()) files.push({ path, mtime: Math.floor(s.mtimeMs), size: s.size });
    } catch {} // listed by git but deleted since
  }
  return files.sort((a, b) => b.mtime - a.mtime).slice(0, SHOWN);
}

/** Saves a file from the phone beside the picture uploads (private, gone after a week) and returns where it is. */
export async function saveFile(name: string, bytes: Uint8Array, now = Date.now()): Promise<string> {
  const dir = join(uploadDir(), "files");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  purge(dir, now);
  const safe = basename(name).replace(/[^\w.-]+/g, "_").replace(/^\.+/, "").slice(-60) || "file";
  const path = join(dir, `${new Date(now).toISOString().replace(/\D/g, "").slice(0, 14)}-${crypto.randomUUID().slice(0, 6)}-${safe}`);
  await Bun.write(path, bytes);
  chmodSync(path, 0o600);
  return path;
}
