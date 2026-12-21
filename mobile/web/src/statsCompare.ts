import type { StatsRange, StatsReport } from "./types.ts";

const AGAINST: Record<StatsRange, string | null> = { today: "yesterday so far", "7d": "the 7 days before", "30d": "the 30 days before", all: null };

/**
 * One line holding this range against the stretch before it ("+12% vs yesterday so far"), or null when there is nothing to
 * hold it against: no earlier stretch, or none of that metric in it (a percent of zero says nothing).
 */
export function versusBefore(range: StatsRange, current: number, before: StatsReport["previous"], metric: "cost" | "tokens"): string | null {
  const against = AGAINST[range];
  if (!against || !before || !(before[metric] > 0)) return null;
  const ratio = current / before[metric];
  // A percent past a few hundred stops being readable; "98×" is.
  if (ratio >= 3) return `${Math.round(ratio)}\u00d7 ${against}`;
  const change = Math.round((ratio - 1) * 100);
  return `${change === 0 ? "same as" : `${change > 0 ? "+" : "\u2212"}${Math.abs(change)}% vs`} ${against}`;
}
