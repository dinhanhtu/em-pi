// How many tool calls and messages an agent has made in the session a pane runs, for the pane list. The session logs only ever grow,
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

/** True when message content holds visible text: a plain string, or a block of type "text" with something in it. */
function hasText(content: unknown): boolean {
  if (typeof content === "string") return content.trim() !== "";
  return blocks(content).some((b) => b.type === "text" && typeof (b as { text?: unknown }).text === "string" && (b as { text: string }).text.trim() !== "");
}

/** 1 when a log line is a message of the conversation: a prompt the person typed or an assistant reply with text; a tool result, a turn that only calls tools, a sub-agent turn and an agy line count none. */
function messageIn(kind: LogKind, line: string): number {
  try {
    if (kind === "omp") {
      if (!line.includes('"role":"user"') && !line.includes('"role":"assistant"')) return 0;
      const o = JSON.parse(line) as Record<string, any>;
      const m = o.type === "message" ? o.message : null;
      return (m?.role === "user" || m?.role === "assistant") && hasText(m.content) ? 1 : 0;
    }
    if (kind === "claude") {
      if ((!line.includes('"type":"user"') && !line.includes('"type":"assistant"')) || line.includes('"type":"tool_result"')) return 0;
      const o = JSON.parse(line) as Record<string, any>;
      if (o.isSidechain || o.isMeta || (o.type !== "user" && o.type !== "assistant")) return 0;
      return hasText(o.message?.content) ? 1 : 0;
    }
    return 0;
  } catch {
    return 0;
  }
}

/** Messages in a run of whole log lines. */
export function countMessages(kind: LogKind, text: string): number {
  let n = 0;
  for (const line of text.split("\n")) if (line) n += messageIn(kind, line);
  return n;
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
  messages: number;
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
      const text = data.subarray(0, end).toString("utf8");
      t.count += countToolCalls(kind, text);
      t.messages += countMessages(kind, text);
      carry = data.subarray(end + 1);
      t.offset = pos - carry.length;
    }
    t.ready = true;
  } finally {
    await fh.close();
  }
}

/** The tally of the session log `file`, brought up to date in the background; null when there is no file. */
function tallyOf(file: string | null, kind: LogKind): Tally | null {
  if (!file) return null;
  let t = tallies.get(file);
  if (!t) tallies.set(file, (t = { offset: 0, count: 0, messages: 0, ready: false, reading: false }));
  try {
    const size = statSync(file).size;
    if (size < t.offset && !t.reading) Object.assign(t, { offset: 0, count: 0, messages: 0, ready: false }); // rewritten shorter: count again
    refresh(file, kind, t, size);
  } catch {
    // no log (any more): keep what was counted
  }
  return t;
}

/** The tool-call count so far for the session log `file`; null while the first read is still going or when there is no log. */
export function toolCallsCached(file: string | null, kind: LogKind): number | null {
  const t = tallyOf(file, kind);
  return t?.ready ? t.count : null;
}

/** The message count so far for the session log `file`; null while the first read is still going, when there is no log, or for agy, whose log has no counted messages. */
export function messagesCached(file: string | null, kind: LogKind): number | null {
  if (kind === "agy") return null;
  const t = tallyOf(file, kind);
  return t?.ready ? t.messages : null;
}

/** Starts a background read of whatever the log gained since the last one. */
function refresh(file: string, kind: LogKind, t: Tally, size: number): void {
  if (size > t.offset && !t.reading) {
    t.reading = true;
    advance(file, kind, t)
      .catch(() => {})
      .finally(() => {
        t.reading = false;
      });
  }
}
