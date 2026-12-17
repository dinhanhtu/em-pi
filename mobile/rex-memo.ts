// Every pane-list caller (the snapshot, the project list, a dozen routes) asks rex for the whole listing, and one listing is
// 1 + sessions + terminals CLI processes. Three phones polling plus those callers spawned several hundred a minute: the rex
// server sat at 160% CPU and the dashboard's memory grew until systemd-oomd killed it. One listing now answers everyone for
// a moment, and a listing still in flight is shared however long it takes.

const entries = new Map<string, { at: number; pending: boolean; value: Promise<unknown> }>();

/** The result of `load` for `key`, reused for `ttlMs` after it started or while it is still running; a failure is not kept. */
export function memo<T>(key: string, ttlMs: number, now: number, load: () => Promise<T>): Promise<T> {
  const hit = entries.get(key);
  if (hit && (hit.pending || now - hit.at < ttlMs)) return hit.value as Promise<T>;
  const entry = { at: now, pending: true, value: load() };
  entries.set(key, entry);
  entry.value.then(
    () => void (entry.pending = false),
    () => {
      if (entries.get(key) === entry) entries.delete(key);
    },
  );
  return entry.value as Promise<T>;
}

/** Drop one kept result so the next ask loads afresh. */
export function forgetMemo(key: string): void {
  entries.delete(key);
}

/** Test hook: forget every kept result. */
export function resetMemo(): void {
  entries.clear();
}
