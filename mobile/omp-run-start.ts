// When the omp run that is going on began: the first user message after the agent last ended a turn. Read from the log's
// tail; when the tail ends before the run's start (a long run of tool calls) the start is unknown, never a wrong later one.

import { closeSync, fstatSync, openSync, readSync } from "node:fs";

const TAIL_BYTES = 4 * 1024 * 1024;
const cache = new Map<string, { size: number; mtime: number; start: number | null }>();

/** Pure: `wholeFile` says the tail begins at the start of the file, so reaching its top proves the run began there. */
export function runStartIn(tail: string, wholeFile: boolean): number | null {
  const lines = tail.split("\n");
  let start: number | null = null;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!;
    if (!line.startsWith('{"type":"message"')) continue;
    const role = /^\{"type":"message".{0,400}?"message":\{"role":"([A-Za-z]+)"/.exec(line)?.[1];
    if (role === "user") {
      const ts = /"timestamp":"([^"]+)"/.exec(line.slice(0, 300))?.[1];
      const at = ts ? Date.parse(ts) : NaN;
      start = Number.isNaN(at) ? start : at;
    } else if (role === "assistant") {
      const stop = /"stopReason":"([A-Za-z]+)"/.exec(line.slice(line.lastIndexOf('"stopReason"')))?.[1];
      if (stop && stop !== "toolUse") return start; // the turn before this one ended here
    }
  }
  return wholeFile ? start : null;
}

/** Cached per file by size and mtime, so polling reads nothing while the log does not grow. */
export function runStart(file: string): number | null {
  let fd: number | null = null;
  try {
    fd = openSync(file, "r");
    const st = fstatSync(fd);
    const hit = cache.get(file);
    if (hit && hit.size === st.size && hit.mtime === st.mtimeMs) return hit.start;
    const len = Math.min(st.size, TAIL_BYTES);
    const buf = Buffer.alloc(len);
    readSync(fd, buf, 0, len, st.size - len);
    const start = runStartIn(buf.toString("utf8"), len === st.size);
    cache.set(file, { size: st.size, mtime: st.mtimeMs, start });
    return start;
  } catch {
    return null;
  } finally {
    if (fd !== null) closeSync(fd);
  }
}
