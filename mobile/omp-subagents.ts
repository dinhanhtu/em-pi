// omp sub-agents. A session `<session>.jsonl` that delegates work gets a sibling directory
// `<session>/` holding each sub-agent's own session, `<name>.jsonl`; a sub-agent that delegates
// in turn gets `<session>/<name>/` the same way. Sub-agents show as one flat list under their
// top-level session. A sub-agent's dashboard id is "<session-uuid>--<name>", with the names of
// its ancestors in front joined by "~" for a nested one. Only names matching SEG ever reach a path.

import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { allFiles, findSessionFile, readHeader, type SessionInfo, sessionsDir, UUID_RE } from "./sessions.ts";

const SEG = /^[A-Za-z0-9][A-Za-z0-9_.-]*$/;
const MAX_DEPTH = 4;

export interface OmpSub {
  id: string;
  segs: string[];
  name: string;
  file: string;
  mtime: number;
  size: number;
  parent: string; // the id of the session or sub-agent that delegated to it
}

const idOf = (uuid: string, segs: string[]): string => `${uuid}--${segs.join("~")}`;

export function parseOmpChildId(id: string): { uuid: string; segs: string[] } | null {
  const i = id.indexOf("--");
  const uuid = id.slice(0, i);
  const segs = id.slice(i + 2).split("~");
  return i > 0 && UUID_RE.test(uuid) && segs.length <= MAX_DEPTH && segs.every((s) => SEG.test(s)) ? { uuid, segs } : null;
}

const noExt = (file: string): string => file.replace(/\.jsonl$/, "");

/** Every sub-agent below the session stored at `file` (`prefix`: the names above it), oldest first. */
export function ompSubagents(file: string, uuid: string, prefix: string[] = []): OmpSub[] {
  const out: OmpSub[] = [];
  const walk = (dir: string, segs: string[], parent: string): void => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // no directory: nothing was delegated
    }
    for (const e of entries) {
      if (e.isFile() && e.name.endsWith(".jsonl") && SEG.test(noExt(e.name))) {
        const name = noExt(e.name);
        const f = join(dir, e.name);
        const st = statSync(f, { throwIfNoEntry: false });
        if (st) out.push({ id: idOf(uuid, [...segs, name]), segs: [...segs, name], name, file: f, mtime: st.mtimeMs, size: st.size, parent });
      } else if (e.isDirectory() && SEG.test(e.name) && segs.length < MAX_DEPTH - 1) {
        // `<name>/` holds what `<name>.jsonl` delegated; without that file its entries belong to whoever owns the directory.
        walk(join(dir, e.name), [...segs, e.name], existsSync(join(dir, `${e.name}.jsonl`)) ? idOf(uuid, [...segs, e.name]) : parent);
      }
    }
  };
  walk(noExt(file), prefix, prefix.length ? idOf(uuid, prefix) : uuid);
  return out.sort((a, b) => a.mtime - b.mtime);
}

export interface OmpChild {
  file: string;
  uuid: string;
  segs: string[];
  name: string;
  parent: string;
}

/** The sub-agent an id names, or null. */
export function resolveOmpChild(id: string, dir?: string): OmpChild | null {
  const c = parseOmpChildId(id);
  const top = c && findSessionFile(c.uuid, dir);
  if (!c || !top) return null;
  const name = c.segs[c.segs.length - 1]!;
  const file = join(noExt(top), ...c.segs.slice(0, -1), `${name}.jsonl`);
  const above = c.segs.slice(0, -1);
  const parent = above.length && existsSync(join(noExt(top), ...above.slice(0, -1), `${above[above.length - 1]}.jsonl`)) ? idOf(c.uuid, above) : c.uuid;
  return existsSync(file) ? { file, uuid: c.uuid, segs: c.segs, name, parent } : null;
}

/** Flat sub-agents as a tree under `root`: each below the one that delegated to it, or at the top if that one is not in the list. */
export function nestSubs<T extends { id: string; parent?: string; children?: T[] }>(flat: T[], root: string): T[] {
  const ids = new Set(flat.map((s) => s.id));
  const build = (s: T): T => {
    const kids = flat.filter((k) => k.parent === s.id).map(build); // a parent is a path prefix, so this cannot loop
    return kids.length ? { ...s, children: kids } : s;
  };
  return flat.filter((s) => s.parent === root || !ids.has(s.parent ?? "")).map(build);
}

/** A sub-agent as a session of its own, in the project of the one that spawned it. */
export const subInfo = (s: OmpSub, of: Pick<SessionInfo, "project" | "cwd">): SessionInfo => ({
  id: s.id,
  project: of.project,
  cwd: of.cwd,
  title: s.name,
  updated: s.mtime,
  size: s.size,
  file: s.file,
  parent: s.parent,
});

/** The newest `limit` sessions, plus any older one that has sub-agents, each with them listed below it. */
export async function listOmpSessions(limit = 60, dir = sessionsDir()): Promise<SessionInfo[]> {
  const cap = Math.min(Math.max(limit, 1), 1000);
  const kept = allFiles(dir).filter((f, i) => i < cap || ompSubagents(f.file, "").length > 0);
  const infos = (await Promise.all(kept.map(readHeader))).filter((i): i is SessionInfo => i !== null);
  return infos.map((i) => {
    const kids = nestSubs(ompSubagents(i.file, i.id).map((s) => subInfo(s, i)), i.id);
    return kids.length ? { ...i, children: kids } : i;
  });
}
