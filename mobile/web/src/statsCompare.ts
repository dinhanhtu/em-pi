import type { AgentTotal, StatsRange, StatsReport, StatsSource } from "./types.ts";

/** The line under a source's Stats figures: where they come from and how far to trust them. `ago` is how long since the newest request. */
export const STATS_FOOT: Record<StatsSource, (ago: string) => string> = {
  omp: (ago) => `Data from omp stats, newest request ${ago}. Costs are estimates, not bills.`,
  agy: (ago) => `Decoded from agy conversation logs, newest request ${ago}. Token counts are approximate.`,
  alibaba: (ago) => `The part of omp's data served by the Alibaba Token Plan, newest request ${ago}. A flat monthly plan has no per-token price, so figures are tokens; the plan's credits are in the quota strip.`,
  claude: (ago) => `From Claude Code session logs, newest request ${ago}. Cost is each session's recorded total spread over its requests; output tokens are under-reported by the logs. Only sessions still on disk count.`,
};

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

/**
 * "Cost +25% vs the 7 days before" for every agent in the totals table together. Cost leads; it falls back to tokens when no agent
 * shown records a price. Null when the range has no earlier stretch or nothing in it.
 */
export function totalsVersus(agents: AgentTotal[], range: StatsRange): string | null {
  const live = agents.filter((a) => a.available && a.before);
  if (live.length === 0) return null;
  const priced = live.filter((a) => a.cost !== null);
  const sum = (rows: AgentTotal[], pick: (a: AgentTotal) => number) => rows.reduce((n, a) => n + pick(a), 0);
  const cost = versusBefore(range, sum(priced, (a) => a.cost ?? 0), { requests: 0, cost: sum(priced, (a) => a.before!.cost ?? 0), tokens: 0 }, "cost");
  if (cost) return `Cost ${cost}`;
  const tokens = versusBefore(range, sum(live, (a) => a.tokens), { requests: 0, cost: 0, tokens: sum(live, (a) => a.before!.tokens) }, "tokens");
  return tokens && `Tokens ${tokens}`;
}

/** What one bar of the over-time chart stands for: "Dec 20: $12.30, 1 request". */
export const barDetail = (label: string, shown: string, requests: number): string =>
  `${label}: ${shown}, ${requests} ${requests === 1 ? "request" : "requests"}`;

/**
 * A row's slice of the range's whole ("38%"), for the By model and By project tables: the bar is scaled to the biggest
 * row, so on its own it never says what share of the spend a project took. Null when there is no whole to take a share of.
 * A sliver reads "<1%" rather than 0%, which would say the row cost nothing.
 */
export function shareLabel(value: number, whole: number): string | null {
  if (!(whole > 0) || !(value > 0)) return null;
  const pct = (value / whole) * 100;
  return pct < 1 ? "<1%" : `${Math.min(100, Math.round(pct))}%`;
}

/**
 * What the rows left out add up to. The server lists a range's top eight models and projects only, so the shares beside the
 * rows stop short of 100% with nothing to say where the rest went. Null when the rows already cover the whole.
 */
export function restLabel(values: readonly number[], whole: number, show: (n: number) => string): string | null {
  const rest = whole - values.reduce((a, b) => a + b, 0);
  const share = shareLabel(rest, whole);
  // Summing floats leaves dust when the rows are everything there is; that is not a row of its own.
  if (!share || rest < whole * 0.0005) return null;
  return `${show(rest)} ${share} in everything else`;
}

/**
 * The bar under a finger at `x` across a plot `width` wide starting at `left`, for dragging along a chart whose bars are too
 * narrow to land on one by one (30 days, All). Clamped to the ends, so a finger that slides past the plot still holds the last bar.
 */
export function barAt(x: number, left: number, width: number, count: number): number | null {
  if (count <= 0 || !(width > 0)) return null;
  return Math.min(count - 1, Math.max(0, Math.floor(((x - left) / width) * count)));
}

/**
 * The caption a chart shows when no bar is picked: "peak $12.30 on Dec 20". The peak alone said how high the tallest bar was but
 * not which one it was, which on 30 days of bars a few pixels wide meant dragging along the chart to find it. A tie names the
 * latest bar, the one nearest now; with nothing in any bar there is no peak to name.
 */
export function peakLabel<T extends { label: string }>(series: readonly T[], value: (p: T) => number, show: (n: number) => string): string {
  let top = -1;
  let name = "";
  for (const p of series) if (value(p) >= top) [top, name] = [value(p), p.label];
  return top > 0 ? `peak ${show(top)} on ${name}` : `peak ${show(Math.max(top, 0))}`;
}
