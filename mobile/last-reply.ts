// What an agent last said, for the pane card: the first words of its newest message that has text, read from the
// session log's tail. A tool call between messages is not a reply, so a run that is deep in tool calls still shows the
// last thing it wrote.

import { closeSync, fstatSync, openSync, readSync } from "node:fs";
import { parseLine, type LineParser } from "./transcript.ts";

const OVERLAP = 256 * 1024; // re-read from before the old end: the writer may have been mid-line there
const SHOWN = 220;
export const MAX_REPLY_MD = 4000;

export interface ReplyPair {
  plain: string;
  md: string;
  images?: string[];
}

const cache = new Map<string, { size: number; mtime: number; reply: ReplyPair | null }>();

/** Pure: the last assistant text in this tail of a log, both as a 1-line summary and as preserved markdown. */
export function lastReplyPartsIn(tail: string, parser: LineParser = parseLine, hint = '"role":"assistant"'): ReplyPair | null {
  const lines = tail.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!;
    if (hint && !line.includes(hint)) continue; // most lines are tool results: not worth parsing
    const texts = parser(line).filter((e) => e.kind === "assistant");
    const entry = texts.at(-1);
    const raw = entry?.text.trim();
    if (!raw) continue;
    const collapsed = raw.replace(/\s+/g, " ").trim();
    if (!collapsed) continue;
    const plain = collapsed.length > SHOWN ? `${collapsed.slice(0, SHOWN - 1).trimEnd()}\u2026` : collapsed;
    const md = entry?.truncated || raw.length > MAX_REPLY_MD ? `${raw.slice(0, MAX_REPLY_MD - 1).trimEnd()}\u2026` : raw;
    const images = [...new Set(texts.flatMap((e) => e.images ?? []))].slice(0, 8);
    return { plain, md, ...(images.length ? { images } : {}) };
  }
  return null;
}

/** Pure: the last assistant text in this tail of a log, on one line and cut to what a card shows. */
export function lastReplyIn(tail: string, parser: LineParser = parseLine): string | null {
  return lastReplyPartsIn(tail, parser)?.plain ?? null;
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
export function lastReplyParts(file: string, parser: LineParser = parseLine, hint = '"role":"assistant"'): ReplyPair | null {
  let fd: number | null = null;
  try {
    fd = openSync(file, "r");
    const st = fstatSync(fd);
    const hit = cache.get(file);
    if (hit && hit.size === st.size && hit.mtime === st.mtimeMs) return hit.reply;
    let reply: ReplyPair | null = null;
    if (hit && st.size > hit.size) {
      reply = lastReplyPartsIn(readRange(fd, Math.max(0, hit.size - OVERLAP), st.size), parser, hint) ?? hit.reply;
    } else {
      for (const window of [1, 8, 32]) {
        const from = Math.max(0, st.size - window * 1024 * 1024);
        reply = lastReplyPartsIn(readRange(fd, from, st.size), parser, hint);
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

export function lastReply(file: string, parser: LineParser = parseLine): string | null {
  return lastReplyParts(file, parser)?.plain ?? null;
}
