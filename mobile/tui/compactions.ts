// The phone's Compaction report (Stats, under the usage numbers) in the text client: what each kind of context compaction freed
// over the last 30 days, how soon the room filled again, and the latest ones. Read-only; `GET /api/compactions` does the reading.

import { agoLabel, compact } from "../web/src/logic.ts";
import { pad, wrap } from "./term.ts";
import { t } from "./theme.ts";

export const COMPACTIONS_PATH = "/api/compactions?days=30";

export interface CompactionKind { agent: string; kind: string; count: number; freedPct: number; noGain: number; medianGapMin: number | null; freed: number }
export interface CompactionRecent { ts: number; agent: string; kind: string; project: string; before: number; after: number; gapMin: number | null }
export interface CompactionSummary { days: number; total: number; kinds: CompactionKind[]; recent: CompactionRecent[] }

// The phone card's words, so the two screens read the same.
export const gapLabel = (min: number): string => (min >= 120 ? `${Math.round(min / 60)} h` : `${Math.round(min)} min`);

export function kindSub(k: CompactionKind): string {
  const parts = [`${k.count} compaction${k.count === 1 ? "" : "s"}, ${compact(k.freed)} tokens freed`];
  if (k.medianGapMin !== null) parts.push(`the next one came ${gapLabel(k.medianGapMin)} later (median)`);
  if (k.noGain > 0) parts.push(`${k.noGain} freed nothing`);
  return parts.join(" · ");
}

const NOTE = "omp and Claude Code write each compaction into the session. agy shows only its fill, so a drop of 10+ points that does not reach 0 is counted as one (inferred).";

export interface CompactionsState {
  report: CompactionSummary | null;
  /** First shown line as asked; MAX_SAFE_INTEGER follows the end, as in the other scrolled screens. */
  from: number;
  /** First line actually shown, which the screen writes back: a step is taken from there, not from an out-of-range ask. */
  at: number;
}

export const startCompactions = (report: CompactionSummary | null): CompactionsState => ({ report, from: 0, at: 0 });

/** One key: scrolls, or names what the caller does. */
export function compactionsKey(s: CompactionsState, k: string): "back" | "reload" | null {
  if (k === "q" || k === "esc") return "back";
  if (k === "r") return "reload";
  const step = k === "up" || k === "k" ? -1 : k === "down" || k === "j" ? 1 : k === "pgup" || k === "ctrl-u" ? -10 : k === "pgdn" || k === "ctrl-d" ? 10 : 0;
  if (step) s.from = Math.max(0, s.at + step);
  else if (k === "g") s.from = 0;
  else if (k === "G") s.from = Number.MAX_SAFE_INTEGER;
  return null;
}

const row = (name: string, figure: string, w: number): string => `  ${t.fg(pad(name, Math.max(1, w - figure.length - 5)))} ${t.cyan(figure)}`;
const sub = (text: string, w: number): string[] => wrap(text, Math.max(10, w - 6)).map((r) => `    ${t.muted(r)}`);

/** Every line of the screen, unscrolled. */
export function compactionLines(s: CompactionsState, w: number, now = Date.now()): string[] {
  const r = s.report;
  if (!r) return [t.muted("  Reading session logs…")];
  if (r.total === 0) return [t.muted(`  No compactions in the last ${r.days} days.`)];
  return [
    `  ${t.accent(`Freed per compaction, last ${r.days} days`)}`,
    ...r.kinds.flatMap((k) => [row(`${k.agent} · ${k.kind}`, `${k.freedPct}%`, w), ...sub(kindSub(k), w)]),
    "",
    `  ${t.accent("Latest")}`,
    ...r.recent.flatMap((c) => [
      row(c.project, `${compact(c.before)} → ${compact(c.after)}`, w),
      ...sub(`${c.agent} · ${c.kind} · ${agoLabel(c.ts, now)}${c.gapMin === null ? "" : ` · ${gapLabel(c.gapMin)} after the one before`}`, w),
    ]),
    "",
    ...wrap(NOTE, Math.max(10, w - 4)).map((x) => `  ${t.muted(x)}`),
  ];
}

export const compactionsHint = "↑↓ PgUp/PgDn scroll · r read again · q back";
