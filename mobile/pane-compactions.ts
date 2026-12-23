// How often the context of one omp pane's session was compacted lately: two in an hour means the room fills straight back up.

import { basename } from "node:path";
import type { CompactionEvent } from "./compaction-parse.ts";
import { refreshedEvents } from "./compaction-scan.ts";

export interface PaneCompactions {
  lastHour: number;
  last24h: number;
  /** When the latest one finished (ms). */
  lastAt: number;
}

const HOUR_MS = 3_600_000;

/** The session's compactions in the last day, or null when it had none. */
export function compactionsOf(events: CompactionEvent[], session: string, now: number): PaneCompactions | null {
  const mine = events.filter((e) => e.agent === "omp" && e.session === session && now - e.ts <= 24 * HOUR_MS);
  if (mine.length === 0) return null;
  return {
    lastHour: mine.filter((e) => now - e.ts <= HOUR_MS).length,
    last24h: mine.length,
    lastAt: Math.max(...mine.map((e) => e.ts)),
  };
}

export async function paneCompactions(sessionFile: string, now = Date.now()): Promise<PaneCompactions | null> {
  return compactionsOf(await refreshedEvents(undefined, now), basename(sessionFile, ".jsonl"), now);
}
