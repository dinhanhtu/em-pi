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

// The other way a screen goes stale: the dashboard is restarting (the tunnel answers 502-504 or 530, or nothing comes back at all)
// and no saved copy covers the route, so the screen just stops updating. 377 such answers in two days of the usage log.
let unreachable = false;

/** Any answer from the dashboard clears it; a gateway page or no answer at all sets it. */
export function setUnreachable(down: boolean): void {
  if (unreachable === down) return;
  unreachable = down;
  for (const l of listeners) l();
}

export const isUnreachable = (): boolean => unreachable;
