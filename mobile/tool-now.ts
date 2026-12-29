// The tool a working agent has called and not yet had a result for, read from the tail of its session log. A log whose
// last entry is a result, a message or the person's prompt has no tool running: the agent is thinking or writing.

import { closeSync, fstatSync, openSync, readSync } from "node:fs";
import type { LineParser } from "./transcript.ts";

export interface ToolNow {
  name: string;
  text: string;
}

const TAIL = 64 * 1024; // a call is short; a result line can be far longer, and it then is the last entry anyway
const SHOWN = 90;

const cache = new Map<string, { size: number; mtime: number; tool: ToolNow | null; last: string | null }>();

/** The call's own words: a transcript line is "name: argument", and for a tool with no single main argument the argument is its whole JSON, where omp's `i` is the intent it stated. */
function whatItDoes(name: string, text: string): string {
  const rest = text.startsWith(`${name}: `) ? text.slice(name.length + 2) : text;
  if (!rest.startsWith("{")) return rest;
  try {
    const args = JSON.parse(rest) as Record<string, unknown>;
    const said = args.i ?? args.description;
    return typeof said === "string" ? said : "";
  } catch {
    return ""; // cut off mid-JSON by the transcript's own limit: the name alone is better than half an object
  }
}

/** Pure: the newest entry in this tail, as a running tool when it is a call. */
export function toolNowIn(tail: string, parser: LineParser): ToolNow | null {
  const lines = tail.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    const entries = lines[i]!.trim() ? parser(lines[i]!) : [];
    const last = entries.at(-1);
    if (!last) continue;
    if (last.kind !== "tool") return null;
    const name = last.tool ?? "tool";
    const text = whatItDoes(name, last.text).replace(/\s+/g, " ").trim();
    return { name, text: text.length > SHOWN ? `${text.slice(0, SHOWN - 1).trimEnd()}\u2026` : text };
  }
  return null;
}

/** Pure: the name of the newest tool call in this tail, running or finished; null when the tail holds none. */
export function lastToolIn(tail: string, parser: LineParser): string | null {
  const lines = tail.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    const entries = lines[i]!.trim() ? parser(lines[i]!) : [];
    for (let j = entries.length - 1; j >= 0; j--) if (entries[j]!.kind === "tool") return entries[j]!.tool ?? "tool";
  }
  return null;
}

/** Cached by size and mtime, so a log that has not grown is not read again. */
export function toolNow(file: string | null, parser: LineParser): ToolNow | null {
  return read(file, parser)?.tool ?? null;
}

/** The tool the agent called most recently, within the log's tail; shares toolNow's cache and read. */
export function lastToolName(file: string | null, parser: LineParser): string | null {
  return read(file, parser)?.last ?? null;
}

function read(file: string | null, parser: LineParser): { tool: ToolNow | null; last: string | null } | null {
  if (!file) return null;
  let fd: number | null = null;
  try {
    fd = openSync(file, "r");
    const st = fstatSync(fd);
    const hit = cache.get(file);
    if (hit && hit.size === st.size && hit.mtime === st.mtimeMs) return hit;
    const from = Math.max(0, st.size - TAIL);
    const buf = Buffer.alloc(st.size - from);
    readSync(fd, buf, 0, buf.length, from);
    let text = buf.toString("utf8");
    if (from > 0) {
      const nl = text.indexOf("\n"); // the window starts mid-line
      text = nl < 0 ? "" : text.slice(nl + 1);
    }
    const entry = { size: st.size, mtime: st.mtimeMs, tool: toolNowIn(text, parser), last: lastToolIn(text, parser) };
    cache.set(file, entry);
    return entry;
  } catch {
    return null; // a log that is gone or unreadable has nothing to show
  } finally {
    if (fd !== null) closeSync(fd);
  }
}
