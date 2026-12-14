// Last user prompt of a pane's omp session, for the pane list. Looked up in the
// background and cached: finding the session costs a process scan, and the
// pane list polls every few seconds.

import type { OmpTarget } from "./detect.ts";
import { sessionForPane } from "./pane-session.ts";
import type { PaneInfo } from "./panes.ts";
import { readPage } from "./transcript.ts";

const TTL_MS = 20_000;
const MAX_CHARS = 160;
const cache = new Map<string, { at: number; prompt: string | null; file: string | null; refreshing: boolean }>();

async function lookup(pane: PaneInfo, target: OmpTarget): Promise<{ prompt: string | null; file: string | null }> {
  const info = await sessionForPane(pane, target);
  if (!info) return { prompt: null, file: null };
  const { entries } = await readPage(info.file, undefined, 100);
  const last = [...entries].reverse().find((e) => e.kind === "user");
  const line = last?.text.split("\n").map((l) => l.trim()).find(Boolean);
  return { prompt: line ? line.slice(0, MAX_CHARS) : null, file: info.file };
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
