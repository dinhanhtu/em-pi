// Whether the screen on show is a copy the service worker saved earlier, because the server could not be reached.
export const CACHED_AT = "x-em-pi-cached-at";

let since: number | null = null;
const listeners = new Set<() => void>();

/** `at` is when the copy was saved; null means the last answer came from the server. */
export function setOffline(at: number | null): void {
  if (since === at) return;
  since = at;
  for (const l of listeners) l();
}

export const subscribeOffline = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export const offlineSince = (): number | null => since;

/** The saved time from a response's headers, or null for a live answer. */
export function savedTime(headers: { get(name: string): string | null }): number | null {
  const n = Number(headers.get(CACHED_AT));
  return Number.isFinite(n) && n > 0 ? n : null;
}
