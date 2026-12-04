// agy keeps only the tail of a long conversation in transcript.jsonl. The steps before it
// survive in the conversation database, as protobuf. They are decoded into the same entries
// the log produces: what the user and the model said, each tool call, its result, and the
// images a step viewed or captured. They sit ahead of the log, paged by a cursor above any
// file offset so the client keeps passing "before" back unchanged.

import { Database } from "bun:sqlite";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { isMediaPath, mediaUrl } from "./agy-media.ts";
import { all, at, stepResult, str } from "./agy-decode.ts";
import { agyDir, transcriptPath } from "./agy-sessions.ts";
import { agySummary } from "./agy-transcript.ts";
import { clip } from "./clip.ts";
import { stepSeconds } from "./agy-usage.ts";
import { pageSize, readPage, type Entry, type LineParser } from "./transcript.ts";
import { readForward } from "./transcript-forward.ts";
import { matches, searchFile, type Hits } from "./transcript-search.ts";

export const HIST_BASE = 2 ** 40;
const COPY = /\/[^\x00-\x1f"]*?\.tempmediaStorage\/media_[^\x00-\x1f"\s/]*?\.(?:png|jpe?g|webp|gif)/gi;
const USER = 14;
const PLANNER = 15;
const BROWSER = 23;
const SKIPPED = new Set([98, 101]); // injected context and system messages: the log hides them too
const cache = new Map<string, { sig: string; entries: Entry[] }>();

/** Index of the first step in transcript.jsonl, or null when it has none. */
export function firstTranscriptStep(file: string): number | null {
  const head = readFileSync(file).subarray(0, 8192).toString("utf8");
  const m = head.match(/"step_index":\s*(\d+)/);
  return m ? Number(m[1]) : null;
}

const parseArgs = (json: string): Record<string, unknown> => {
  try {
    const v: unknown = JSON.parse(json);
    return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

interface Row {
  idx: number;
  type: number;
  metadata: Uint8Array | null;
  payload: Uint8Array;
}

function stepEntries(r: Row, id: string, seen: Set<string>): Entry[] {
  if (SKIPPED.has(r.type)) return [];
  const secs = r.metadata ? stepSeconds(r.metadata) : 0;
  const ts = secs ? new Date(secs * 1000).toISOString() : "";
  const make = (n: number, kind: Entry["kind"], text: string, tool?: string, images?: string[]): Entry => ({
    id: `${r.idx}:${n}`,
    ts,
    kind,
    ...(tool ? { tool } : {}),
    ...clip(kind, text),
    ...(images?.length ? { images } : {}),
  });
  if (r.type === USER) {
    const text = str(r.payload, 2, 19).trim();
    return text ? [make(0, "user", text)] : [];
  }
  if (r.type === PLANNER) {
    const body = at(r.payload, 20);
    if (!body) return [];
    const out: Entry[] = [];
    const content = str(body, 1).trim();
    if (content) out.push(make(0, "assistant", content));
    all(body, 7).forEach((call, i) => {
      const name = str(call, 2);
      if (name) out.push(make(i + 1, "tool", agySummary(name, parseArgs(str(call, 3))), name));
    });
    return out;
  }
  // Any other step is a tool's result; the call itself is on the planner step before it.
  const head = at(r.payload, 5, 4);
  const name = head ? str(head, 2) : r.type === BROWSER ? "browser" : "";
  if (!name) return [];
  const copies = [...new Set(Buffer.from(r.payload).toString("utf8").match(COPY) ?? [])].filter((p) => !seen.has(p) && isMediaPath(id, p) && existsSync(p));
  copies.forEach((p) => seen.add(p)); // a browser step lists every earlier capture again
  const viewed = name === "view_file" && head ? String(parseArgs(str(head, 3)).AbsolutePath ?? "") : "";
  // The original is shown when it can be served, else the copy agy made of it.
  const shown = viewed && isMediaPath(id, viewed) && existsSync(viewed) ? [viewed] : copies;
  const text = stepResult(r.payload) || (shown.length ? viewed || `${shown.length} screenshot${shown.length === 1 ? "" : "s"}` : "");
  return text ? [make(0, "result", text, name, shown.map((p) => mediaUrl(id, p)))] : [];
}

function build(db: Database, id: string, before: number): Entry[] {
  const out: Entry[] = [];
  const seen = new Set<string>();
  const rows = db
    .query<Row, [number]>("SELECT idx, step_type AS type, metadata, step_payload AS payload FROM steps WHERE idx < ? AND step_payload IS NOT NULL ORDER BY idx")
    .iterate(before);
  for (const r of rows) out.push(...stepEntries(r, id, seen));
  return out;
}

/** Entries for the steps that are in the conversation database but no longer in the transcript, oldest first. */
export function agyHistory(id: string, root = agyDir()): Entry[] {
  const tp = transcriptPath(root, id);
  const file = join(root, "conversations", `${id}.db`);
  if (!existsSync(tp) || !existsSync(file)) return [];
  const before = firstTranscriptStep(tp);
  if (!before) return [];
  const st = statSync(file);
  const sig = `${st.mtimeMs}:${st.size}:${before}`;
  const hit = cache.get(file);
  if (hit?.sig === sig) return hit.entries;
  let db: Database | null = null;
  let entries: Entry[] = [];
  try {
    db = new Database(file, { readonly: true });
    entries = build(db, id, before);
  } catch {
    // Missing table or a database mid-write: no history this time.
  } finally {
    db?.close();
  }
  entries.forEach((e, i) => (e.at = HIST_BASE + i)); // opens at its place in the history
  cache.set(file, { sig, entries });
  return entries;
}

type Page = { entries: Entry[]; cursor: number | null };

const olderThan = (hist: Entry[], end: number, want: number): Page => {
  const start = Math.max(0, end - want);
  return { entries: hist.slice(start, end), cursor: start > 0 ? HIST_BASE + start : null };
};

/** One page of an agy conversation: the log first, then, once it runs out, the older steps from the database. */
export async function agyPage(id: string, before: number | undefined, limit: number, parser: LineParser, root = agyDir()): Promise<Page> {
  const want = pageSize(limit);
  if (before !== undefined && before >= HIST_BASE) return olderThan(agyHistory(id, root), before - HIST_BASE, want);
  const page = await readPage(transcriptPath(root, id), before, limit, parser);
  if (page.cursor !== null) return page;
  const hist = agyHistory(id, root);
  const fill = olderThan(hist, hist.length, Math.max(want - page.entries.length, 0));
  return { entries: [...fill.entries, ...page.entries], cursor: fill.cursor };
}

/**
 * The oldest messages of an agy conversation first, `after` being the `next` of the page before (0 for the start):
 * the database's older steps come before the log, so a cursor at or above HIST_BASE is a position in them and one
 * below it a byte offset in the log.
 */
export async function agyForward(id: string, after: number, limit: number, parser: LineParser, root = agyDir()): Promise<{ entries: Entry[]; next: number | null }> {
  const want = pageSize(limit);
  const hist = agyHistory(id, root);
  const at = after >= HIST_BASE ? after - HIST_BASE : after === 0 ? 0 : hist.length;
  const own = hist.slice(at, at + want);
  const reached = at + own.length;
  if (reached < hist.length) return { entries: own, next: HIST_BASE + reached };
  if (own.length >= want) return { entries: own, next: HIST_BASE + hist.length };
  const log = await readForward(transcriptPath(root, id), after >= HIST_BASE || after === 0 ? 0 : after, want - own.length, parser);
  return { entries: [...own, ...log.entries], next: log.next };
}

/** Search an agy conversation: the log from its end, then the database's older steps (cursors at or above HIST_BASE). */
export async function agySearch(id: string, query: string, before: number | undefined, parser: LineParser, root = agyDir(), max = 20): Promise<Hits> {
  const lower = query.toLowerCase();
  const hist = agyHistory(id, root);
  let hits: Hits["hits"] = [];
  let size = 0;
  let end = hist.length;
  if (before === undefined || before < HIST_BASE) {
    const log = await searchFile(transcriptPath(root, id), query, before, max, parser);
    if (log.cursor !== null) return log;
    ({ hits, size } = log);
  } else end = before - HIST_BASE;
  for (let i = Math.min(end, hist.length) - 1; i >= 0; i--) {
    hits.push(...matches([hist[i]!], HIST_BASE + i, lower));
    if (hits.length >= max) return { hits, cursor: i > 0 ? HIST_BASE + i : null, size };
  }
  return { hits, cursor: null, size };
}
