// An omp `ask` form blocks the agent on you, but the form is not in the captured pane
// text, so the screen heuristic cannot see it. The session log can: omp writes a
// tool_execution_start for the ask and a toolResult only after you answer.

import { closeSync, fstatSync, openSync, readSync } from "node:fs";

const TAIL_BYTES = 512 * 1024;
const MAX_AGE_MS = 24 * 3_600_000;
const cache = new Map<string, { size: number; mtime: number; pending: boolean }>();

/** Pure: does this tail of a session log end with an ask that has no result yet? */
export function pendingAsk(tail: string, now = Date.now()): boolean {
  const open = new Map<string, number>();
  for (const line of tail.split("\n")) {
    if (line.includes('"tool_execution_start"') && line.includes('"toolName":"ask"')) {
      try {
        const d = JSON.parse(line).data as { toolCallId: string; startedAt?: string };
        open.set(d.toolCallId, d.startedAt ? Date.parse(d.startedAt) : now);
      } catch {}
    } else if (open.size > 0 && line.includes('"role":"toolResult"')) {
      try {
        open.delete(JSON.parse(line).message.toolCallId);
      } catch {}
    }
  }
  return [...open.values()].some((at) => now - at < MAX_AGE_MS);
}

/** Cached per file by size and mtime, so polling an idle session reads nothing. */
export function hasPendingAsk(file: string): boolean {
  let fd: number | null = null;
  try {
    fd = openSync(file, "r");
    const st = fstatSync(fd);
    const hit = cache.get(file);
    if (hit && hit.size === st.size && hit.mtime === st.mtimeMs) return hit.pending;
    const len = Math.min(st.size, TAIL_BYTES);
    const buf = Buffer.alloc(len);
    readSync(fd, buf, 0, len, st.size - len);
    // A cut-off first line is skipped by the JSON parse above.
    const pending = pendingAsk(buf.toString("utf8"));
    cache.set(file, { size: st.size, mtime: st.mtimeMs, pending });
    return pending;
  } catch {
    return false;
  } finally {
    if (fd !== null) closeSync(fd);
  }
}
