// How many tool calls an agent has made in the session a pane runs, for the pane list. The session logs only ever grow,
// so each one is read once and then only from where the last read stopped; the first read of a big log runs in the
// background and the count shows up on a later poll (null until then), like the other cached lookups of the list.

import { statSync } from "node:fs";
import { open } from "node:fs/promises";

export type LogKind = "omp" | "claude" | "agy";

const CHUNK = 1 << 20;

interface Block {
  type?: string;
  name?: string;
}

function blocks(content: unknown): Block[] {
  return Array.isArray(content) ? (content as Block[]) : [];
}

/** Tool calls in one log line of the given agent; a line that only mentions one (a tool result) counts none. */
function callsIn(kind: LogKind, line: string): number {
  const marker = kind === "omp" ? '"toolCall"' : kind === "claude" ? '"tool_use"' : '"tool_calls"';
  if (!line.includes(marker)) return 0;
  try {
    const o = JSON.parse(line) as Record<string, any>;
    if (kind === "omp") return o.type === "message" && o.message?.role === "assistant" ? blocks(o.message.content).filter((b) => b.type === "toolCall").length : 0;
    if (kind === "claude") return o.type === "assistant" && !o.isSidechain ? blocks(o.message?.content).filter((b) => b.type === "tool_use" && b.name).length : 0;
    return o.type === "PLANNER_RESPONSE" && Array.isArray(o.tool_calls) ? o.tool_calls.length : 0;
  } catch {
    return 0;
  }
}

/** Tool calls in a run of whole log lines. */
export function countToolCalls(kind: LogKind, text: string): number {
  let n = 0;
  for (const line of text.split("\n")) if (line) n += callsIn(kind, line);
  return n;
}

interface Tally {
  offset: number; // bytes counted so far, always at the start of a line
  count: number;
  ready: boolean; // the whole log has been read once
  reading: boolean;
}

const tallies = new Map<string, Tally>();

async function advance(file: string, kind: LogKind, t: Tally): Promise<void> {
  const fh = await open(file, "r");
  try {
    const buf = Buffer.allocUnsafe(CHUNK);
    let carry: Buffer = Buffer.alloc(0);
    let pos = t.offset;
    for (;;) {
      const { bytesRead } = await fh.read(buf, 0, CHUNK, pos);
      if (bytesRead === 0) break;
      pos += bytesRead;
      const data = Buffer.concat([carry, buf.subarray(0, bytesRead)]);
      const end = data.lastIndexOf(10);
      if (end < 0) {
        carry = data;
        continue;
      }
      t.count += countToolCalls(kind, data.subarray(0, end).toString("utf8"));
      carry = data.subarray(end + 1);
      t.offset = pos - carry.length;
    }
    t.ready = true;
  } finally {
    await fh.close();
  }
}

/** The count so far for the session log `file`; null while the first read is still going or when there is no log. */
export function toolCallsCached(file: string | null, kind: LogKind): number | null {
  if (!file) return null;
  let t = tallies.get(file);
  if (!t) tallies.set(file, (t = { offset: 0, count: 0, ready: false, reading: false }));
  let size: number;
  try {
    size = statSync(file).size;
  } catch {
    return t.ready ? t.count : null;
  }
  if (size < t.offset && !t.reading) Object.assign(t, { offset: 0, count: 0, ready: false }); // rewritten shorter: count again
  if (size > t.offset && !t.reading) {
    t.reading = true;
    advance(file, kind, t)
      .catch(() => {})
      .finally(() => {
        t.reading = false;
      });
  }
  return t.ready ? t.count : null;
}
