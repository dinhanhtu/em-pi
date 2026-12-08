// A short memory for answers that cost a scan of omp's stats database (hundreds of MB, ~1 s of blocked event loop each): the phone polls
// several of them every minute, and the database itself is only synced once a minute, so a repeat inside `ttlMs` gains nothing.

export function ttlCache<T>(ttlMs: number, clock: () => number = Date.now): (key: string, load: () => T) => T {
  const kept = new Map<string, { at: number; value: T }>();
  return (key, load) => {
    const now = clock();
    const hit = kept.get(key);
    if (hit && now - hit.at < ttlMs) return hit.value;
    const value = load();
    kept.set(key, { at: now, value });
    return value;
  };
}
