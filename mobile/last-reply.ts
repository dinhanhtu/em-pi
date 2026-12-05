// What an agent last said, for the pane card: the first words of its newest message that has text, read from the
// session log's tail. A tool call between messages is not a reply, so a run that is deep in tool calls still shows the
// last thing it wrote.

import { closeSync, fstatSync, openSync, readSync } from "node:fs";
import { parseLine, type LineParser } from "./transcript.ts";

const OVERLAP = 256 * 1024; // re-read from before the old end: the writer may have been mid-line there
const SHOWN = 220;
const cache = new Map<string, { size: number; mtime: number; reply: string | null }>();

/** Pure: the last assistant text in this tail of a log, on one line and cut to what a card shows. */
export function lastReplyIn(tail: string, parser: LineParser = parseLine): string | null {
  const lines = tail.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!;
    if (!line.includes('"role":"assistant"')) continue; // most lines are tool results: not worth parsing
    const texts = parser(line).filter((e) => e.kind === "assistant");
    const text = texts.at(-1)?.text.replace(/\s+/g, " ").trim();
    if (text) return text.length > SHOWN ? `${text.slice(0, SHOWN - 1).trimEnd()}\u2026` : text;
  }
  return null;
}

function readRange(fd: number, from: number, to: number): string {
  const buf = Buffer.alloc(to - from);
  readSync(fd, buf, 0, to - from, from);
  return buf.toString("utf8");
}

/**
 * Cached per file by size and mtime, so polling an idle session reads nothing. A log that grew is read only from a little
 * before its old end, keeping the earlier reply when the new part holds none; a run of tool calls can be hundreds of MB
 * long, so a first look widens its window until it finds a reply or has read the file (up to 32 MB).
 */
export function lastReply(file: string, parser: LineParser = parseLine): string | null {
  let fd: number | null = null;
  try {
    fd = openSync(file, "r");
    const st = fstatSync(fd);
    const hit = cache.get(file);
    if (hit && hit.size === st.size && hit.mtime === st.mtimeMs) return hit.reply;
    let reply: string | null = null;
    if (hit && st.size > hit.size) {
      reply = lastReplyIn(readRange(fd, Math.max(0, hit.size - OVERLAP), st.size), parser) ?? hit.reply;
    } else {
      for (const window of [1, 8, 32]) {
        const from = Math.max(0, st.size - window * 1024 * 1024);
        reply = lastReplyIn(readRange(fd, from, st.size), parser);
        if (reply || from === 0) break;
      }
    }
    cache.set(file, { size: st.size, mtime: st.mtimeMs, reply });
    return reply;
  } catch {
    return null; // a log that is gone or unreadable has nothing to show
  } finally {
    if (fd !== null) closeSync(fd);
  }
}
