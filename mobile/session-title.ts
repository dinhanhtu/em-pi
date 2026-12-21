// The title omp gave a pane's session, for the pane list. Read in the background and cached: the list polls every few
// seconds, and omp rewrites the title record in place while the session goes on, so it is read again now and then.

import { readHeader } from "./sessions.ts";

const TTL_MS = 30_000;
const cache = new Map<string, { at: number; title: string | null; refreshing: boolean }>();

/** `null` while omp has not titled the session. */
export async function readTitle(file: string): Promise<string | null> {
  const info = await readHeader({ file, mtime: 0, size: 0 });
  return info && info.title !== "(untitled)" ? info.title : null;
}

/** What is cached now; a stale or missing entry is refreshed in the background. */
export function sessionTitleCached(file: string | null, now = Date.now()): string | null {
  if (!file) return null;
  const hit = cache.get(file);
  if (hit && (hit.refreshing || now - hit.at < TTL_MS)) return hit.title;
  const entry = { at: now, title: hit?.title ?? null, refreshing: true };
  cache.set(file, entry);
  readTitle(file)
    .then((title) => Object.assign(entry, { title }))
    .catch(() => {})
    .finally(() => Object.assign(entry, { at: Date.now(), refreshing: false }));
  return entry.title;
}
