// The provider of the model an omp session last switched to, read from its log. A long session's log is hundreds of
// MB and the last model change can be far from the end, so the log is read backwards in chunks (up to 64 MB) the first
// time, and afterwards only what was appended since.

import { closeSync, openSync, readSync, statSync } from "node:fs";

const CHUNK = 4 * 1024 * 1024;
const MAX_SCAN = 64 * 1024 * 1024;

interface Known {
  size: number;
  provider: string | null;
}
const known = new Map<string, Known>();

function readAt(fd: number, from: number, to: number): string {
  const buf = Buffer.alloc(to - from);
  readSync(fd, buf, 0, to - from, from);
  return buf.toString("utf8");
}

// An assistant message says which provider answered it, right before its model. Text inside a message is
// JSON-escaped (a quote is `\"`), so a log line quoting this pattern does not match.
const ANSWERED_BY = /"provider":"([A-Za-z0-9._-]+)","model":"/g;

/** The provider of whichever came last in `text`: an assistant message's answer or a model change ("anthropic" for `anthropic/claude-sonnet-5-5`). A change after the last answer counts at once, so a switch shows before the new model has said anything. */
export function providerIn(text: string): string | null {
  let latest: { at: number; provider: string } | null = null;
  for (const m of text.matchAll(ANSWERED_BY)) latest = { at: m.index, provider: m[1]! };
  for (const m of text.matchAll(/^\{"type":"model_change".*$/gm)) {
    try {
      const model = (JSON.parse(m[0]) as { model?: unknown }).model;
      if (typeof model === "string" && model.includes("/") && (!latest || m.index > latest.at)) latest = { at: m.index, provider: model.slice(0, model.indexOf("/")) };
    } catch {
      // a line cut by the start of the window
    }
  }
  return latest?.provider ?? null;
}

/** Null when the log shows no model change in what was read. */
export function lastModelProvider(file: string): string | null {
  let fd: number | null = null;
  try {
    const size = statSync(file).size;
    const prev = known.get(file);
    const before = prev && prev.size <= size ? prev : undefined; // a log that got shorter is a different file
    if (before && before.size === size) return before.provider;
    fd = openSync(file, "r");
    // From the end back to what was read last time (or 64 MB), a chunk at a time, until a model change turns up.
    const floor = before && before.size < size ? before.size : Math.max(0, size - MAX_SCAN);
    let provider: string | null = null;
    for (let end = size; end > floor && provider === null; end -= CHUNK) {
      provider = providerIn(readAt(fd, Math.max(floor, end - CHUNK), end));
    }
    const result = provider ?? before?.provider ?? null;
    known.set(file, { size, provider: result });
    return result;
  } catch {
    return null;
  } finally {
    if (fd !== null) closeSync(fd);
  }
}
