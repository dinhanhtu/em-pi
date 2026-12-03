// Total cost and tokens of each omp session, summed from omp's stats database. A session's
// sub-agents log to files under a directory named like the session file, so a message
// counts toward every ancestor path and a session looks itself up by its own path.

import { dirname } from "node:path";
import { openStats, statsAvailable, statsDbPath } from "./stats.ts";

const TTL_MS = 30_000;
export interface Totals {
  cost: number;
  tokens: number;
}
let cached: { at: number; file: string; totals: Map<string, Totals> } | null = null;

export function sessionTotals(file = statsDbPath(), now = Date.now()): Map<string, Totals> {
  if (cached && cached.file === file && now - cached.at < TTL_MS) return cached.totals;
  const totals = new Map<string, Totals>();
  if (statsAvailable(file)) {
    try {
      const rows = openStats(file).query("SELECT session_file AS f, sum(cost_total) AS cost, sum(input_tokens + output_tokens + cache_read_tokens + cache_write_tokens) AS tokens FROM messages GROUP BY session_file").all() as ({ f: string } & Totals)[];
      for (const { f, cost, tokens } of rows) {
        for (let key = f.replace(/\.jsonl$/, ""); key.length > 1 && dirname(key) !== key; key = dirname(key)) {
          const t = totals.get(key) ?? { cost: 0, tokens: 0 };
          totals.set(key, { cost: t.cost + cost, tokens: t.tokens + tokens });
        }
      }
    } catch {
      // Database mid-sync or without the table: no totals rather than a failed list.
    }
  }
  cached = { at: now, file, totals };
  return totals;
}

/** Totals of the session stored in `sessionFile`, sub-agents included; zeros when omp recorded none. */
export const totalsOfSession = (totals: Map<string, Totals>, sessionFile: string): Totals => totals.get(sessionFile.replace(/\.jsonl$/, "")) ?? { cost: 0, tokens: 0 };
