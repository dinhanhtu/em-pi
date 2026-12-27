// The phone's Stats numbers under the per-agent table, in the text client: for one agent and range the totals, the spend per day,
// and the models and projects that took it (`GET /api/stats?range=&source=`). Read-only; the figures are the phone's own.

import { agoLabel, compact, folderLabel, money, rankSub } from "../web/src/logic.ts";
import { peakLabel, restLabel, shareLabel, STATS_FOOT, versusBefore } from "../web/src/statsCompare.ts";
import type { StatsGroup, StatsRange, StatsReport, StatsSource } from "../web/src/types.ts";
import { pad, wrap } from "./term.ts";
import { t } from "./theme.ts";
import { RANGES } from "./views.ts";

export const SOURCES: StatsSource[] = ["omp", "agy", "claude", "alibaba"];

export interface BreakdownState {
  source: StatsSource;
  range: StatsRange;
  report: StatsReport | null;
  /** First shown line as asked; MAX_SAFE_INTEGER follows the end, as in the other scrolled screens. */
  from: number;
  /** First line actually shown, which the screen writes back: a step is taken from there, not from an out-of-range ask. */
  at: number;
}

export const startBreakdown = (source: StatsSource, range: StatsRange): BreakdownState => ({ source, range, report: null, from: 0, at: 0 });
export const breakdownPath = (s: Pick<BreakdownState, "source" | "range">): string => `/api/stats?range=${s.range}&source=${s.source}`;

// agy and the Alibaba plan have no price per token, so the phone ranks them by tokens.
const byTokens = (s: StatsSource): boolean => s === "agy" || s === "alibaba";
const tokensOf = (r: StatsGroup): number => r.input + r.output + r.cacheRead + r.cacheWrite;

const step = <T>(all: readonly T[], from: T, by: number): T => all[(all.indexOf(from) + by + all.length) % all.length]!;

/** One key: scrolls, or names what the caller does. A changed agent or range drops the old figures, which belong to the old pick. */
export function breakdownKey(s: BreakdownState, k: string): "back" | "reload" | null {
  if (k === "q" || k === "esc") return "back";
  if (k === "r") return "reload";
  const by = k === "right" || k === "l" ? 1 : k === "left" || k === "h" ? -1 : 0;
  const rangeBy = k === "]" ? 1 : k === "[" ? -1 : 0;
  if (by || rangeBy) {
    if (by) s.source = step(SOURCES, s.source, by);
    else s.range = step(RANGES, s.range, rangeBy);
    (s.report = null), (s.from = 0);
    return "reload";
  }
  const move = k === "up" || k === "k" ? -1 : k === "down" || k === "j" ? 1 : k === "pgup" || k === "ctrl-u" ? -10 : k === "pgdn" || k === "ctrl-d" ? 10 : 0;
  if (move) s.from = Math.max(0, s.at + move);
  else if (k === "g") s.from = 0;
  else if (k === "G") s.from = Number.MAX_SAFE_INTEGER;
  return null;
}

const BARS = "▁▂▃▄▅▆▇█";

/** One bar per day, cut to `width` by keeping the tallest of the days that share a bar. */
export function spark(values: readonly number[], width: number): string {
  if (values.length === 0 || width < 1) return "";
  const cols = Math.min(values.length, width);
  const cells = Array.from({ length: cols }, (_, i) => Math.max(...values.slice(Math.floor((i * values.length) / cols), Math.floor(((i + 1) * values.length) / cols))));
  const top = Math.max(...cells);
  return cells.map((v) => (top > 0 && v > 0 ? BARS[Math.max(0, Math.ceil((v / top) * BARS.length) - 1)]! : BARS[0]!)).join("");
}

const notes = (text: string, indent: number, w: number): string[] => wrap(text, Math.max(10, w - indent)).map((x) => `${" ".repeat(indent)}${t.muted(x)}`);

function ranking(title: string, rows: StatsGroup[], label: (name: string) => string, value: (r: StatsGroup) => number, show: (n: number) => string, whole: number, withTotal: boolean, w: number): string[] {
  if (rows.length === 0) return [];
  const out = ["", `  ${t.accent(title)}`];
  for (const r of rows) {
    const share = shareLabel(value(r), whole);
    const figure = `${show(value(r))}${share ? ` ${share}` : ""}`;
    out.push(`  ${t.fg(pad(label(r.name), Math.max(1, w - figure.length - 5)))} ${t.cyan(figure)}`, ...notes(rankSub(r, withTotal), 4, w));
  }
  const rest = restLabel(rows.map(value), whole, show);
  return rest ? [...out, ...notes(rest, 4, w)] : out;
}

/** Every line of the screen, unscrolled. */
export function breakdownLines(s: BreakdownState, w: number, now = Date.now()): string[] {
  const head = [
    `  ${t.soft("Agent:")} ${SOURCES.map((x) => t.pill(x, x === s.source)).join("")}`,
    `  ${t.soft("Range:")} ${RANGES.map((x) => t.pill(x, x === s.range)).join("")}`,
  ];
  const r = s.report;
  if (!r) return [...head, "", t.muted("  Reading stats…")];
  const o = r.overall;
  const priced = !byTokens(s.source);
  const all = tokensOf({ name: "", ...o });
  const versus = versusBefore(s.range, priced ? o.cost : all, r.previous, priced ? "cost" : "tokens");
  const value = priced ? (g: StatsGroup) => g.cost : tokensOf;
  const show = priced ? money : compact;
  const facts = [
    `${compact(o.requests)} requests${o.errors > 0 ? `, ${compact(o.errors)} errors` : ", no errors"}`,
    priced ? `${money(o.cost)} est. cost` : "",
    `${compact(all)} tokens (${compact(o.output)} output)`,
    `${(o.cacheRate * 100).toFixed(1)}% cache hit${o.tokensPerSecond ? `, ${Math.round(o.tokensPerSecond)} tok/s` : ""}`,
  ].filter(Boolean);
  const days = r.series.length > 1 ? ["", `  ${t.cyan(spark(r.series.map((p) => (priced ? p.cost : p.tokens)), Math.max(1, w - 4)))}`, `  ${t.muted(peakLabel(r.series, (p) => (priced ? p.cost : p.tokens), show))}`] : [];
  return [
    ...head,
    "",
    ...facts.flatMap((f) => wrap(f, Math.max(10, w - 4)).map((x) => `  ${t.fg(x)}`)),
    ...(versus ? [`  ${t.soft(versus)}`] : []),
    ...days,
    ...ranking("By model", r.byModel, (n) => n, value, show, value({ name: "", ...o }), priced, w),
    ...ranking("By project", r.byFolder, s.source === "omp" || s.source === "alibaba" ? folderLabel : (n) => n, value, show, value({ name: "", ...o }), priced, w),
    ...(r.asOf ? ["", ...notes(STATS_FOOT[s.source](agoLabel(r.asOf, now)), 2, w)] : []),
  ];
}

export const breakdownHint = "←→ agent · [ ] range · ↑↓ PgUp/PgDn scroll · r read again · q back";
