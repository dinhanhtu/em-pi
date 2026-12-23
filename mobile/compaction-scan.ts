// The compaction log: every omp and Claude Code session file is read once, from where the last read stopped, and each
// compaction found is appended to compactions.jsonl. 3 GB of omp sessions is too much to read per request, and the
// log keeps the record when omp later prunes a session. agy needs no copy: its fill ledger is already the log.

import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { open } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { claudeDir } from "./claude-sessions.ts";
import { agyCompactions, parseClaudeLine, parseOmpLine, summarize, type CompactionEvent, type CompactionSummary } from "./compaction-parse.ts";
import { agyContextPath } from "./pane-context.ts";
import { allFiles, readHeader, sessionsDir } from "./sessions.ts";

const CHUNK = 8 * 1024 * 1024;
const HORIZON_MS = 90 * 86_400_000; // the longest range the report offers
const MIN_INTERVAL_MS = 30_000;

export interface Sources {
  dir: string; // where the log and its read positions live
  omp: string;
  claude: string;
  agy: string;
}

export const defaultSources = (): Sources => ({
  dir: process.env.EM_COMPACTIONS_DIR ?? join(homedir(), ".cache", "em-pi"),
  omp: sessionsDir(),
  claude: join(claudeDir(), "projects"),
  agy: agyContextPath(),
});

/** Every complete line of `path` from byte `from` that holds `needle`; returns where an unfinished last line begins, to resume from. */
export async function scanFile(path: string, from: number, needle: string, onLine: (line: string) => void, chunkSize = CHUNK): Promise<number> {
  const want = Buffer.from(needle);
  const fh = await open(path, "r");
  try {
    const size = (await fh.stat()).size;
    const chunk = Buffer.allocUnsafe(chunkSize);
    let pos = from;
    let carry: Buffer = Buffer.alloc(0);
    while (pos < size) {
      const { bytesRead } = await fh.read(chunk, 0, Math.min(chunkSize, size - pos), pos);
      if (bytesRead === 0) break;
      pos += bytesRead;
      const buf = carry.length ? Buffer.concat([carry, chunk.subarray(0, bytesRead)]) : chunk.subarray(0, bytesRead);
      const last = buf.lastIndexOf(10);
      if (last < 0) {
        carry = Buffer.from(buf);
        continue;
      }
      for (let hit = buf.indexOf(want); hit !== -1 && hit < last; ) {
        const end = buf.indexOf(10, hit);
        onLine(buf.toString("utf8", buf.lastIndexOf(10, hit) + 1, end));
        hit = buf.indexOf(want, end);
      }
      carry = Buffer.from(buf.subarray(last + 1)); // a copy: the chunk is reused
    }
    return pos - carry.length;
  } finally {
    await fh.close();
  }
}

interface Target {
  file: string;
  size: number;
  events: (found: string[]) => Promise<CompactionEvent[]>;
  needle: string;
}

function claudeTargets(root: string, since: number): Target[] {
  if (!existsSync(root)) return [];
  const out: Target[] = [];
  for (const d of readdirSync(root, { withFileTypes: true })) {
    if (!d.isDirectory()) continue;
    for (const f of readdirSync(join(root, d.name))) {
      const file = join(root, d.name, f);
      const st = f.endsWith(".jsonl") ? statSync(file, { throwIfNoEntry: false }) : undefined;
      if (!st || st.mtimeMs < since) continue;
      const session = basename(f, ".jsonl");
      out.push({ file, size: st.size, needle: '"compact_boundary"', events: async (lines) => lines.flatMap((l) => parseClaudeLine(l, session) ?? []) });
    }
  }
  return out;
}

function ompTargets(root: string, since: number): Target[] {
  return allFiles(root)
    .filter((f) => f.mtime >= since)
    .map((f) => ({
      file: f.file,
      size: f.size,
      needle: '"type":"compaction"',
      events: async (lines) => {
        const project = (await readHeader(f))?.project ?? basename(join(f.file, ".."));
        const session = basename(f.file, ".jsonl");
        return lines.flatMap((l) => parseOmpLine(l, session, project) ?? []);
      },
    }));
}

const logPath = (s: Sources): string => join(s.dir, "compactions.jsonl");
const positionsPath = (s: Sources): string => join(s.dir, "compaction-scan.json");

/** Reads what has been written since the last read and appends the compactions in it to the log. */
export async function updateLog(s: Sources, now = Date.now()): Promise<number> {
  mkdirSync(s.dir, { recursive: true });
  let positions: Record<string, number> = {};
  try {
    positions = JSON.parse(readFileSync(positionsPath(s), "utf8")) as Record<string, number>;
  } catch {
    // first run, or damaged: everything inside the horizon is read again, and the log's ids drop the repeats
  }
  const since = now - HORIZON_MS;
  let added = 0;
  for (const t of [...ompTargets(s.omp, since), ...claudeTargets(s.claude, since)]) {
    const from = (positions[t.file] ?? 0) > t.size ? 0 : (positions[t.file] ?? 0); // a file shorter than before was rewritten
    if (from === t.size) continue;
    const lines: string[] = [];
    try {
      positions[t.file] = await scanFile(t.file, from, t.needle, (l) => lines.push(l));
    } catch {
      continue; // pruned or unreadable mid-scan: the next pass tries again
    }
    const events = await t.events(lines);
    if (events.length) appendFileSync(logPath(s), events.map((e) => `${JSON.stringify(e)}\n`).join(""));
    added += events.length;
  }
  writeFileSync(positionsPath(s), JSON.stringify(positions));
  return added;
}

const agyMemo = new Map<string, { stamp: string; events: CompactionEvent[] }>();

/** Everything logged so far plus agy's drops, each event once. */
export function readEvents(s: Sources): CompactionEvent[] {
  const byId = new Map<string, CompactionEvent>();
  if (existsSync(logPath(s))) {
    for (const line of readFileSync(logPath(s), "utf8").split("\n")) {
      try {
        const e = JSON.parse(line) as CompactionEvent;
        byId.set(e.id, e);
      } catch {
        // the blank last line
      }
    }
  }
  const st = statSync(s.agy, { throwIfNoEntry: false });
  if (st) {
    const stamp = `${st.mtimeMs}:${st.size}`;
    let hit = agyMemo.get(s.agy);
    if (hit?.stamp !== stamp) agyMemo.set(s.agy, (hit = { stamp, events: agyCompactions(readFileSync(s.agy, "utf8").split("\n")) }));
    for (const e of hit.events) byId.set(e.id, e);
  }
  return [...byId.values()];
}

const passes = new Map<string, { running: Promise<unknown> | null; finished: number }>();

/** Everything in the log, brought up to date at most every 30 s; requests that arrive meanwhile share one pass. */
export async function refreshedEvents(s = defaultSources(), now = Date.now()): Promise<CompactionEvent[]> {
  let pass = passes.get(s.dir);
  if (!pass) passes.set(s.dir, (pass = { running: null, finished: 0 }));
  const p = pass;
  if (!p.running && Date.now() - p.finished > MIN_INTERVAL_MS) {
    p.running = updateLog(s, now)
      .catch(() => 0) // a broken read must not take the report down; the log so far still answers
      .finally(() => {
        p.running = null;
        p.finished = Date.now();
      });
  }
  await p.running;
  return readEvents(s);
}

/** The report for the last `days` days. */
export async function compactionSummary(days: number, s = defaultSources(), now = Date.now()): Promise<CompactionSummary> {
  return summarize(await refreshedEvents(s, now), days, now);
}
