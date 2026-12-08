// The messages waiting for one pane, in the text client: listed with when each goes out, one taken back with `x`.
// Fed by GET /api/queued?pane=, and cancelled by POST /api/queued/<id>/cancel, as the phone's QueuePanel does.

import type { Queued } from "../web/src/types.ts";
import { dueLabel } from "../web/src/queueTime.ts";

/** One row per message: the marker, when it goes out, and the words (with how many pictures go along). */
export function queuedLines(items: Queued[], sel: number, width: number, now = Date.now()): string[] {
  if (items.length === 0) return ["Nothing is waiting for this pane. (l queues a message)"];
  return items.map((q, i) => {
    const pics = q.pictures ? ` [${q.pictures} picture${q.pictures === 1 ? "" : "s"}]` : "";
    const row = `${i === sel ? "\u203a" : " "} ${dueLabel(q.notBefore, q.createdAt, now)} \u00b7 ${q.text}${pics}`;
    return [...row].length > width ? `${[...row].slice(0, Math.max(1, width - 1)).join("")}\u2026` : row;
  });
}

/** The selected row after a move key; unchanged for any other key. */
export function queuedMove(sel: number, count: number, k: string): number {
  if (k === "up" || k === "k") return Math.max(0, sel - 1);
  if (k === "down" || k === "j") return Math.min(Math.max(0, count - 1), sel + 1);
  return sel;
}
