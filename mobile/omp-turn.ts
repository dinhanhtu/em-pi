// Whether an omp session is in the middle of a turn, read from its log. The screen cannot say: omp's status line ticks
// (clock, elapsed time, tokens per second), so its output never stops changing, even when the agent is waiting for you.

import { closeSync, fstatSync, openSync, readSync } from "node:fs";

const TAIL_BYTES = 512 * 1024;
const STALE_MS = 30 * 60_000; // a turn that has written nothing for this long is a log left by a crash, not work
const cache = new Map<string, { size: number; mtime: number; turn: Turn }>();

export type Turn = "running" | "done" | null;

/**
 * Pure: the state after the last message in this tail of a log. A user message, a tool result or an assistant message
 * that called a tool means the agent is still going; an assistant message that ended its turn (stopped, ran out of
 * room, failed or was aborted) means it is waiting for you. Null when the tail holds no message.
 */
export function turnOf(tail: string): Turn {
  const lines = tail.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!;
    if (!line.startsWith('{"type":"message"')) continue;
    const role = /^\{"type":"message".{0,400}?"message":\{"role":"([A-Za-z]+)"/.exec(line)?.[1];
    if (role === "user" || role === "toolResult") return "running";
    if (role !== "assistant") continue; // fileMention and the like are not the agent speaking
    // A real key: quotes inside message text are escaped, so text that mentions it does not match.
    const stop = /"stopReason":"([A-Za-z]+)"/.exec(line.slice(line.lastIndexOf('"stopReason"')))?.[1];
    if (!stop) return null; // cut off before its end
    return stop === "toolUse" ? "running" : "done";
  }
  return null;
}

/** Cached per file by size and mtime, so polling an idle session reads nothing. */
export function ompTurn(file: string, now = Date.now()): Turn {
  let fd: number | null = null;
  try {
    fd = openSync(file, "r");
    const st = fstatSync(fd);
    let hit = cache.get(file);
    if (!hit || hit.size !== st.size || hit.mtime !== st.mtimeMs) {
      const len = Math.min(st.size, TAIL_BYTES);
      const buf = Buffer.alloc(len);
      readSync(fd, buf, 0, len, st.size - len);
      hit = { size: st.size, mtime: st.mtimeMs, turn: turnOf(buf.toString("utf8")) };
      cache.set(file, hit);
    }
    return hit.turn === "running" && now - hit.mtime > STALE_MS ? null : hit.turn;
  } catch {
    return null;
  } finally {
    if (fd !== null) closeSync(fd);
  }
}
