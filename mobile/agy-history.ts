// agy keeps only the tail of a long conversation in transcript.jsonl. Steps before it
// survive in the conversation database, as protobuf whose strings (tool arguments,
// screenshot paths) can be read as text. Of those only the images are recovered: a
// viewed screenshot, or the files a browser subagent captured. They are shown ahead of
// the transcript, under the step that produced them.

import { Database } from "bun:sqlite";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { isMediaPath, mediaUrl } from "./agy-media.ts";
import { agyDir, transcriptPath } from "./agy-sessions.ts";
import { stepSeconds } from "./agy-usage.ts";
import type { Entry } from "./transcript.ts";

const MAX_ENTRIES = 300;
const COPY = /\/[^\x00-\x1f"]*?\.tempmediaStorage\/media_[^\x00-\x1f"\s/]*?\.(?:png|jpe?g|webp|gif)/gi;
const VIEWED = /"AbsolutePath":"((?:[^"\\]|\\.)*)"/;
const cache = new Map<string, { sig: string; entries: Entry[] }>();

/** Index of the first step in transcript.jsonl, or null when it has none. */
export function firstTranscriptStep(file: string): number | null {
  const head = readFileSync(file).subarray(0, 8192).toString("utf8");
  const m = head.match(/"step_index":\s*(\d+)/);
  return m ? Number(m[1]) : null;
}

function viewedPath(payload: string): string {
  const m = VIEWED.exec(payload);
  if (!m) return "";
  try {
    return JSON.parse(`"${m[1]}"`) as string;
  } catch {
    return "";
  }
}

function build(db: Database, id: string, before: number): Entry[] {
  const rows = db
    .query<{ idx: number; metadata: Uint8Array | null; payload: Uint8Array }, [number]>(
      `SELECT idx, metadata, step_payload AS payload FROM steps
       WHERE idx < ? AND step_payload IS NOT NULL
         AND (instr(CAST(step_payload AS BLOB), CAST('.tempmediaStorage/' AS BLOB)) > 0)
       ORDER BY idx`,
    )
    .all(before);
  const out: Entry[] = [];
  const seen = new Set<string>(); // a browser subagent step lists every earlier capture again
  for (const r of rows) {
    const payload = Buffer.from(r.payload).toString("utf8");
    const copies = [...new Set(payload.match(COPY) ?? [])].filter((p) => !seen.has(p) && isMediaPath(id, p) && existsSync(p));
    if (!copies.length) continue;
    copies.forEach((p) => seen.add(p));
    const secs = r.metadata ? stepSeconds(r.metadata) : 0;
    const base = { id: `${r.idx}:0`, ts: secs ? new Date(secs * 1000).toISOString() : "" };
    const viewed = viewedPath(payload);
    if (viewed) {
      // The original is shown when it can be served, else the copy agy made of it.
      const images = (isMediaPath(id, viewed) && existsSync(viewed) ? [viewed] : copies).map((p) => mediaUrl(id, p));
      out.push({ ...base, kind: "tool", tool: "view_file", text: `view_file: ${viewed}`.slice(0, 160), images });
    } else {
      out.push({ ...base, kind: "result", tool: "browser", text: `browser screenshots (${copies.length})`, images: copies.map((p) => mediaUrl(id, p)) });
    }
  }
  return out.slice(-MAX_ENTRIES);
}

/** Image entries for steps that are in the conversation database but no longer in the transcript. */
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
  cache.set(file, { sig, entries });
  return entries;
}
