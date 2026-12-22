/** A horizontal drag that is clearly a swipe: far enough, mostly sideways, quick, and not from the screen's edge (where the browser's own back gesture lives). */
export const SWIPE_MIN_PX = 90;
export const SWIPE_MAX_MS = 700;
export const SWIPE_EDGE_PX = 28;

/** +1 for a swipe to the left (the next project), -1 for a swipe to the right, 0 for anything else, a vertical scroll above all. */
export function swipeStep(dx: number, dy: number, ms: number, startX: number, width: number): -1 | 0 | 1 {
  if (ms > SWIPE_MAX_MS || Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < 2 * Math.abs(dy)) return 0;
  if (startX < SWIPE_EDGE_PX || startX > width - SWIPE_EDGE_PX) return 0;
  return dx < 0 ? 1 : -1;
}

/**
 * The project a swipe lands on: `null` is All projects, which sits before the first chip, so the swipe walks the row the way it reads.
 * `undefined` at either end, where there is nothing further (no wrapping: a swipe past the last chip must not jump back to the start).
 */
export function stepProject(keys: string[], current: string | null, step: -1 | 1): string | null | undefined {
  const at = current === null ? -1 : keys.indexOf(current);
  if (current !== null && at < 0) return undefined;
  const to = at + step;
  if (to < -1 || to >= keys.length) return undefined;
  return to === -1 ? null : keys[to];
}
