// An omp `ask` form blocks the agent on you, but the form is not in the captured pane
// text, so the screen heuristic cannot see it. The session log can: omp writes a
// tool_execution_start for the ask and a toolResult only after you answer.

import { closeSync, fstatSync, openSync, readSync } from "node:fs";

const TAIL_BYTES = 512 * 1024;
const MAX_AGE_MS = 24 * 3_600_000;
const cache = new Map<string, { size: number; mtime: number; info: AskInfo | null }>();

export interface AskInfo {
  question: string;
  options: string[];
}

/** The question and choices of the ask call with this id, from the assistant message that made it. */
function askCall(tail: string, id: string): AskInfo {
  for (const line of tail.split("\n")) {
    if (!line.includes(id) || !line.includes('"toolCall"')) continue;
    try {
      const blocks = (JSON.parse(line).message?.content ?? []) as { type?: string; id?: string; arguments?: { questions?: { question?: string; options?: { label?: string }[] }[] } }[];
      const call = blocks.find((b) => b.type === "toolCall" && b.id === id);
      const first = call?.arguments?.questions?.[0];
      if (first) return { question: String(first.question ?? ""), options: (first.options ?? []).map((o) => String(o.label ?? "")).filter(Boolean) };
    } catch {}
  }
  return { question: "", options: [] };
}

/** Pure: the newest ask in this tail of a session log that has no result yet, with what it asks; null when none is open. */
export function pendingAskInfo(tail: string, now = Date.now()): AskInfo | null {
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
  const live = [...open].filter(([, at]) => now - at < MAX_AGE_MS);
  return live.length ? askCall(tail, live[live.length - 1]![0]) : null;
}

/** Pure: does this tail of a session log end with an ask that has no result yet? */
export const pendingAsk = (tail: string, now = Date.now()): boolean => pendingAskInfo(tail, now) !== null;

export const hasPendingAsk = (file: string): boolean => openAsk(file) !== null;

/** Cached per file by size and mtime, so polling an idle session reads nothing. */
export function openAsk(file: string): AskInfo | null {
  let fd: number | null = null;
  try {
    fd = openSync(file, "r");
    const st = fstatSync(fd);
    const hit = cache.get(file);
    if (hit && hit.size === st.size && hit.mtime === st.mtimeMs) return hit.info;
    const len = Math.min(st.size, TAIL_BYTES);
    const buf = Buffer.alloc(len);
    readSync(fd, buf, 0, len, st.size - len);
    // A cut-off first line is skipped by the JSON parse above.
    const info = pendingAskInfo(buf.toString("utf8"));
    cache.set(file, { size: st.size, mtime: st.mtimeMs, info });
    return info;
  } catch {
    return null;
  } finally {
    if (fd !== null) closeSync(fd);
  }
}
