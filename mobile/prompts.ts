// Last user prompt of a pane's omp session, for the pane list. Looked up in the
// background and cached: finding the session costs a process scan, and the
// pane list polls every few seconds.

import { closeSync, fstatSync, openSync, readSync } from "node:fs";
import type { OmpTarget } from "./detect.ts";
import { sessionForPane } from "./pane-session.ts";
import type { PaneInfo } from "./panes.ts";
import { readPage, type LineParser } from "./transcript.ts";

const TTL_MS = 20_000;
const MAX_CHARS = 160;
const OVERLAP = 256 * 1024;
const cache = new Map<string, { at: number; prompt: string | null; file: string | null; refreshing: boolean }>();
const fileCache = new Map<string, { size: number; mtime: number; prompt: string | null }>();

const firstPromptLine = (text: string | undefined): string | null => {
  const line = text?.split("\n").map((l) => l.trim()).find(Boolean);
  return line ? line.slice(0, MAX_CHARS) : null;
};

/** Pure: the newest user prompt's first non-empty line in `tail`, cut to MAX_CHARS. */
export function lastPromptIn(tail: string, parser: LineParser, hint: string): string | null {
  const lines = tail.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!;
    if (hint && !line.includes(hint)) continue;
    const users = parser(line).filter((e) => e.kind === "user");
    const entry = users.at(-1);
    const prompt = firstPromptLine(entry?.text);
    if (prompt) return prompt;
  }
  return null;
}

function readRange(fd: number, from: number, to: number): string {
  const buf = Buffer.alloc(to - from);
  readSync(fd, buf, 0, to - from, from);
  return buf.toString("utf8");
}

/**
 * Latest user prompt from a session transcript file (claude / agy), cached by size and mtime
 * so polling an idle pane reads nothing. Widens up to 32 MB on first read if tool output is long.
 */
export function lastPromptFromFile(file: string, parser: LineParser, hint: string): string | null {
  let fd: number | null = null;
  try {
    fd = openSync(file, "r");
    const st = fstatSync(fd);
    const hit = fileCache.get(file);
    if (hit && hit.size === st.size && hit.mtime === st.mtimeMs) return hit.prompt;
    let prompt: string | null = null;
    if (hit && st.size > hit.size) {
      prompt = lastPromptIn(readRange(fd, Math.max(0, hit.size - OVERLAP), st.size), parser, hint) ?? hit.prompt;
    } else {
      for (const window of [1, 8, 32]) {
        const from = Math.max(0, st.size - window * 1024 * 1024);
        prompt = lastPromptIn(readRange(fd, from, st.size), parser, hint);
        if (prompt || from === 0) break;
      }
    }
    fileCache.set(file, { size: st.size, mtime: st.mtimeMs, prompt });
    return prompt;
  } catch {
    return null;
  } finally {
    if (fd !== null) closeSync(fd);
  }
}

async function lookup(pane: PaneInfo, target: OmpTarget): Promise<{ prompt: string | null; file: string | null }> {
  const info = await sessionForPane(pane, target);
  if (!info) return { prompt: null, file: null };
  const { entries } = await readPage(info.file, undefined, 100);
  const last = [...entries].reverse().find((e) => e.kind === "user");
  return { prompt: firstPromptLine(last?.text), file: info.file };
}

/** Session log file of the pane's omp, once the background lookup has found it. */
export const sessionFileCached = (paneId: string): string | null => cache.get(paneId)?.file ?? null;

/** Returns what is cached now and refreshes in the background when stale. */
export function lastPromptCached(pane: PaneInfo, target: OmpTarget, now = Date.now()): string | null {
  const hit = cache.get(pane.paneId);
  if (hit && (hit.refreshing || now - hit.at < TTL_MS)) return hit.prompt;
  const entry = { at: now, prompt: hit?.prompt ?? null, file: hit?.file ?? null, refreshing: true };
  cache.set(pane.paneId, entry);
  lookup(pane, target)
    .then((found) => Object.assign(entry, found))
    .catch(() => {})
    .finally(() => Object.assign(entry, { at: Date.now(), refreshing: false }));
  return entry.prompt;
}
