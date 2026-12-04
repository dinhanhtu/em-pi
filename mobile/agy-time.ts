// The same time lookup for an agy conversation: the older steps from the database come first (cursors at or above
// HIST_BASE), then the log (byte offsets).

import { agyDir, transcriptPath } from "./agy-sessions.ts";
import { HIST_BASE, agyHistory } from "./agy-history.ts";
import type { LineParser } from "./transcript.ts";
import { spanOf, spotAtTime, type Span, type Spot } from "./transcript-time.ts";

const dated = (ts: string): boolean => ts !== "" && !Number.isNaN(Date.parse(ts));

export async function agySpotAtTime(id: string, time: number, parser: LineParser, root = agyDir()): Promise<Spot | null> {
  const hist = agyHistory(id, root);
  const i = hist.findIndex((e) => dated(e.ts) && Date.parse(e.ts) >= time);
  if (i >= 0) return { id: hist[i]!.id, at: HIST_BASE + i, ts: hist[i]!.ts };
  const log = await spotAtTime(transcriptPath(root, id), time, parser);
  if (!log) {
    const last = hist.findLast((e) => dated(e.ts));
    return last ? { id: last.id, at: HIST_BASE + hist.indexOf(last), ts: last.ts } : null;
  }
  // A log offset of 0 would read as "the start of the conversation", which begins in the database.
  return log.at === 0 && hist.length > 0 ? { ...log, at: HIST_BASE + hist.length } : log;
}

export async function agySpan(id: string, parser: LineParser, root = agyDir()): Promise<Span | null> {
  const hist = agyHistory(id, root).filter((e) => dated(e.ts));
  const log = await spanOf(transcriptPath(root, id), parser);
  const first = hist[0]?.ts ?? log?.first;
  const last = log?.last ?? hist.at(-1)?.ts;
  return first && last ? { first, last } : null;
}
