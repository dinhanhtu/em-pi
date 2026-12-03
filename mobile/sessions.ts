// omp session files: listing and lookup. Files reach 150 MB, so nothing here
// reads more than a stat and the first line (see transcript.ts for content).

import { existsSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const HEADER_BYTES = 64 * 1024;

export interface SessionInfo {
  id: string;
  project: string;
  cwd: string;
  title: string;
  updated: number;
  size: number;
  file: string;
  parent?: string; // sub-agents only: the session or sub-agent that delegated to it
  children?: SessionInfo[]; // the sub-agents below it, flat
}

export const sessionsDir = (env: Record<string, string | undefined> = process.env): string =>
  env.OMP_SESSIONS_DIR ?? join(homedir(), ".omp", "agent", "sessions");

interface FileStat {
  file: string;
  mtime: number;
  size: number;
}

export function allFiles(dir: string): FileStat[] {
  if (!existsSync(dir)) return [];
  const out: FileStat[] = [];
  for (const d of readdirSync(dir, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    for (const f of readdirSync(join(dir, d.name))) {
      if (!f.endsWith(".jsonl")) continue;
      const file = join(dir, d.name, f);
      const st = statSync(file, { throwIfNoEntry: false });
      if (st) out.push({ file, mtime: st.mtimeMs, size: st.size });
    }
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}

const idFromName = (file: string): string => basename(file, ".jsonl").split("_").pop() ?? "";

// omp prefixes titles with Nerd Font icons (private-use code points) that render as boxes on a phone.
const cleanTitle = (t: string | undefined): string => t?.replace(/[\uE000-\uF8FF\u{F0000}-\u{10FFFF}]/gu, "").trim() || "(untitled)";

// Line 1 can be a `title` record (omp rewrites it in place) with the `session`
// header on line 2, so merge the first few lines; the title record wins.
export async function readHeader(f: FileStat): Promise<SessionInfo | null> {
  const text = await Bun.file(f.file).slice(0, HEADER_BYTES).text();
  const head: { id?: string; cwd?: string; title?: string } = {};
  for (const line of text.split("\n", 6)) {
    try {
      const rec = JSON.parse(line) as { type?: string; id?: string; cwd?: string; title?: string };
      if (rec.type === "session") Object.assign(head, { id: rec.id, cwd: rec.cwd, title: head.title ?? rec.title });
      else if (rec.type === "title") head.title = rec.title;
    } catch {
      // partial last line of the window, or damage: skip it
    }
  }
  const id = head.id ?? idFromName(f.file);
  if (!UUID_RE.test(id)) return null;
  const cwd = head.cwd ?? "";
  return { id, cwd, project: basename(cwd) || basename(join(f.file, "..")), title: cleanTitle(head.title), updated: f.mtime, size: f.size, file: f.file };
}

export async function listSessions(limit = 60, dir = sessionsDir()): Promise<SessionInfo[]> {
  const newest = allFiles(dir).slice(0, Math.min(Math.max(limit, 1), 1000));
  const infos = await Promise.all(newest.map(readHeader));
  return infos.filter((i): i is SessionInfo => i !== null);
}

/** Only UUIDs reach the file system, so an id can never name a path. */
export function findSessionFile(id: string, dir = sessionsDir()): string | null {
  if (!UUID_RE.test(id)) return null;
  return allFiles(dir).find((f) => f.file.endsWith(`_${id}.jsonl`))?.file ?? null;
}

export async function newestForCwd(cwd: string, dir = sessionsDir()): Promise<SessionInfo | null> {
  for (const f of allFiles(dir).slice(0, 200)) {
    const info = await readHeader(f);
    if (info?.cwd === cwd) return info;
  }
  return null;
}
