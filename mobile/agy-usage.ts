// Per-request model usage for agy (Antigravity CLI), decoded from the protobuf
// blobs in each conversation database (conversations/<id>.db): step metadata holds
// usage and time, gen_metadata the model name.
// The schema is not published: field numbers below were read off real rows and
// cross-checked (output = response + thinking tokens on every row sampled), so
// treat the figures as approximate.

import { Database } from "bun:sqlite";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { agyDir, workspaceOf } from "./agy-sessions.ts";

export interface AgyRequest {
  ts: number; // unix ms
  model: string;
  input: number; // uncached prompt tokens
  output: number; // response + thinking tokens
  cacheRead: number;
}

export type Field = { f: number; n: number; b: Uint8Array | null };

export function* fields(buf: Uint8Array): Generator<Field> {
  let i = 0;
  const varint = (): number => {
    let r = 0;
    let mul = 1;
    for (;;) {
      const c = buf[i++];
      if (c === undefined) throw new RangeError("truncated");
      r += (c & 0x7f) * mul;
      if (c < 0x80) return r;
      mul *= 128;
    }
  };
  while (i < buf.length) {
    const key = varint();
    const f = Math.floor(key / 8);
    const wire = key % 8;
    if (wire === 0) yield { f, n: varint(), b: null };
    else if (wire === 2) {
      const len = varint();
      if (i + len > buf.length) throw new RangeError("truncated");
      yield { f, n: 0, b: buf.subarray(i, i + len) };
      i += len;
    } else if (wire === 1) i += 8;
    else if (wire === 5) i += 4;
    else throw new RangeError("bad wire type");
  }
}

export const sub = (buf: Uint8Array, f: number): Uint8Array | null => {
  for (const x of fields(buf)) if (x.f === f && x.b) return x.b;
  return null;
};

const text = new TextDecoder();

/** Request id and model name of one gen_metadata blob; the id ties it to a step's usage. */
export function parseGen(blob: Uint8Array): { key: string; model: string } | null {
  try {
    const inner = sub(blob, 1);
    const usage = inner && sub(inner, 4);
    if (!inner || !usage) return null;
    let id = "";
    let alias = "";
    let name = "";
    for (const x of fields(inner)) {
      if (x.f === 19 && x.b) alias = text.decode(x.b);
      if (x.f === 21 && x.b) name = text.decode(x.b);
    }
    for (const x of fields(usage)) if ((x.f === 11 || x.f === 7) && x.b && !id) id = text.decode(x.b);
    return id ? { key: id, model: name || alias || "unknown" } : null;
  } catch {
    return null;
  }
}

/** One step's metadata blob: the model request it recorded (usage plus time), or null. */
export function parseStep(blob: Uint8Array): (AgyRequest & { key: string }) | null {
  try {
    const usage = sub(blob, 9);
    const stamp = sub(blob, 1);
    if (!usage || !stamp) return null;
    const u = new Map<number, number>();
    let key = "";
    for (const x of fields(usage)) {
      if (!x.b) u.set(x.f, x.n);
      else if ((x.f === 11 || x.f === 7) && !key) key = text.decode(x.b);
    }
    let sec = 0;
    for (const x of fields(stamp)) if (x.f === 1 && !x.b) sec = x.n;
    if (!sec || !key || !u.has(3)) return null;
    return { key, ts: sec * 1000, model: "", input: u.get(2) ?? 0, output: u.get(3) ?? 0, cacheRead: u.get(5) ?? 0 };
  } catch {
    return null;
  }
}

/** Unix seconds a step's metadata blob was stamped at, or 0. */
export function stepSeconds(blob: Uint8Array): number {
  try {
    const stamp = sub(blob, 1);
    if (!stamp) return 0;
    for (const x of fields(stamp)) if (x.f === 1 && !x.b) return x.n;
  } catch {
    // A damaged blob has no time.
  }
  return 0;
}

export interface AgyUsageRow extends AgyRequest {
  project: string;
  conversation: string;
}

const cache = new Map<string, { sig: string; rows: AgyRequest[] }>();

function readConversation(file: string): AgyRequest[] {
  const st = statSync(file);
  const sig = `${st.mtimeMs}:${st.size}`;
  const hit = cache.get(file);
  if (hit?.sig === sig) return hit.rows;
  const rows: AgyRequest[] = [];
  let db: Database | null = null;
  try {
    db = new Database(file, { readonly: true });
    const models = new Map<string, string>();
    for (const r of db.query<{ data: Uint8Array }, []>("SELECT data FROM gen_metadata").iterate()) {
      const g = parseGen(r.data);
      if (g) models.set(g.key, g.model);
    }
    const seen = new Set<string>();
    for (const r of db.query<{ metadata: Uint8Array }, []>("SELECT metadata FROM steps WHERE metadata IS NOT NULL AND step_type IN (15, 23)").iterate()) {
      const q = parseStep(r.metadata);
      if (!q || seen.has(q.key)) continue;
      seen.add(q.key);
      rows.push({ ts: q.ts, model: models.get(q.key) ?? "unknown", input: q.input, output: q.output, cacheRead: q.cacheRead });
    }
  } catch {
    // Missing table or a database mid-write: skip this conversation for now.
  } finally {
    db?.close();
  }
  cache.set(file, { sig, rows });
  return rows;
}

/** Every model request across all conversations, labelled with the conversation's project. */
export function readAgyUsage(root = agyDir()): AgyUsageRow[] {
  const dir = join(root, "conversations");
  if (!existsSync(dir)) return [];
  const projects = new Map<string, string>();
  const summaries = join(root, "conversation_summaries.db");
  if (existsSync(summaries)) {
    const db = new Database(summaries, { readonly: true });
    try {
      for (const r of db.query<{ conversation_id: string; workspace_uris: string }, []>("SELECT conversation_id, workspace_uris FROM conversation_summaries").all()) {
        projects.set(r.conversation_id, workspaceOf(r.workspace_uris).project);
      }
    } catch {
      // Summaries unreadable: everything falls under "agy".
    } finally {
      db.close();
    }
  }
  const out: AgyUsageRow[] = [];
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".db")) continue;
    const conversation = name.slice(0, -3);
    const project = projects.get(conversation) ?? "agy";
    for (const q of readConversation(join(dir, name))) out.push({ ...q, project, conversation });
  }
  return out;
}
