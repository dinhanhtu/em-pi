// A rex CLI call that fails or times out (the box is busy, five calls ride one poll) must not make a pane vanish:
// a block whose process call failed reads as "no agent" and the phone's Agents list drops it, so the person
// came back to an empty list. The last good answer stands in for a short while; a fresh one always replaces it.

const kept = new Map<string, { at: number; value: unknown }>();

/** `fresh` when the call answered, else the last answer for `key` no older than `ttlMs`, else null. */
export function lastGood<T>(key: string, fresh: T | null, now: number, ttlMs: number): T | null {
  if (fresh !== null) {
    kept.set(key, { at: now, value: fresh });
    return fresh;
  }
  const hit = kept.get(key);
  return hit && now - hit.at < ttlMs ? (hit.value as T) : null;
}

/** The kept answer for `key` while it is younger than `ttlMs` and was taken after `after` (when its block last spoke); else null. */
export function recent<T>(key: string, now: number, ttlMs: number, after = 0): T | null {
  const hit = kept.get(key);
  return hit && now - hit.at < ttlMs && hit.at > after ? (hit.value as T) : null;
}

/** Test hook: forget every kept answer. */
export function resetLastGood(): void {
  kept.clear();
}
