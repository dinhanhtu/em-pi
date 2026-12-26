// What each pane has been doing lately, for the strip on its card: the status the list computes on every poll, kept as
// runs of one status over the last half hour. Memory only: a restart starts the strip empty rather than inventing a past.

import type { PaneStatus } from "./status.ts";

export interface Segment {
  from: number;
  to: number;
  s: PaneStatus;
}

export const WINDOW_MS = 30 * 60_000;
// Polls come every few seconds. A longer silence means nobody was asking, so the status in between is unknown, not held.
const GAP_MS = 30_000;

export class PaneActivity {
  private log = new Map<string, Segment[]>();

  note(paneId: string, s: PaneStatus, now: number): void {
    const segs = this.log.get(paneId) ?? [];
    const last = segs.at(-1);
    if (last && now - last.to <= GAP_MS) {
      if (last.s === s) last.to = now;
      else segs.push({ from: last.to, to: now, s }); // the change happened somewhere since the last poll: start where that ended
    } else {
      segs.push({ from: now, to: now, s });
    }
    while (segs.length > 0 && segs[0]!.to < now - WINDOW_MS) segs.shift();
    this.log.set(paneId, segs);
  }

  /** The runs inside the window, the oldest cut to its start; a status seen once has no length yet. */
  of(paneId: string, now: number): Segment[] {
    const start = now - WINDOW_MS;
    return (this.log.get(paneId) ?? []).filter((g) => g.to >= start && g.to > g.from).map((g) => ({ ...g, from: Math.max(g.from, start) }));
  }

  keepOnly(live: Set<string>): void {
    for (const id of this.log.keys()) if (!live.has(id)) this.log.delete(id);
  }
}

let shared: PaneActivity | null = null;
export const paneActivity = (): PaneActivity => (shared ??= new PaneActivity());
