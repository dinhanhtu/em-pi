import type { Status } from "./types.ts";

export interface ActivitySegment {
  from: number;
  to: number;
  s: Status;
}

export const ACTIVITY_WINDOW_MS = 30 * 60_000;
const MIN_PCT = 1.2; // a run of seconds still has to be seen

export interface ActivityBar {
  s: Status;
  left: number;
  width: number;
}

/** Each run as a bar along the window that ends now, in percent of its width. */
export function activityBars(segments: ActivitySegment[], now: number): ActivityBar[] {
  const start = now - ACTIVITY_WINDOW_MS;
  return segments.flatMap((g) => {
    const from = Math.max(g.from, start);
    const to = Math.min(g.to, now);
    if (to < from) return [];
    const width = Math.max(((to - from) / ACTIVITY_WINDOW_MS) * 100, MIN_PCT);
    const left = Math.min(((from - start) / ACTIVITY_WINDOW_MS) * 100, 100 - width);
    return [{ s: g.s, left, width }];
  });
}

const WORD: Record<Status, string> = { working: "working", attention: "waiting for you", idle: "idle" };

/** "working 12 min, idle 8 min": the time in each status, longest first; empty when nothing was seen. */
export function activitySummary(segments: ActivitySegment[], now: number): string {
  const start = now - ACTIVITY_WINDOW_MS;
  const total = new Map<Status, number>();
  for (const g of segments) total.set(g.s, (total.get(g.s) ?? 0) + Math.max(0, Math.min(g.to, now) - Math.max(g.from, start)));
  return [...total]
    .filter(([, ms]) => ms >= 30_000)
    .sort((a, b) => b[1] - a[1])
    .map(([s, ms]) => `${WORD[s]} ${Math.round(ms / 60_000)} min`)
    .join(", ");
}

/** A flat idle strip says nothing; show it once something happened or runs now. */
export const worthShowing = (segments: ActivitySegment[], running: boolean): boolean => running || segments.some((g) => g.s !== "idle");

export interface SubAgent {
  id: string;
  name: string;
  parent: string | null;
  working: boolean;
}

export interface SubRow extends SubAgent {
  depth: number;
}

/** The sub-agents as an indented list, each right below the one that spawned it; `parent` is a path prefix, so it never loops. */
export function subRows(subs: SubAgent[]): SubRow[] {
  const below = (parent: string | null, depth: number): SubRow[] =>
    subs.filter((s) => s.parent === parent).flatMap((s) => [{ ...s, depth }, ...below(s.id, depth + 1)]);
  return below(null, 0);
}
