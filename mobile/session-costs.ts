// Total cost of each omp session, summed from omp's stats database. A session's
// sub-agents log to files under a directory named like the session file, so a message
// counts toward every ancestor path and a session looks itself up by its own path.

import { dirname } from "node:path";
import { STATS_DB, openStats, statsAvailable } from "./stats.ts";

const TTL_MS = 30_000;
let cached: { at: number; file: string; costs: Map<string, number> } | null = null;

export function sessionCosts(file = STATS_DB, now = Date.now()): Map<string, number> {
  if (cached && cached.file === file && now - cached.at < TTL_MS) return cached.costs;
  const costs = new Map<string, number>();
  if (statsAvailable(file)) {
    try {
      const rows = openStats(file).query("SELECT session_file AS f, sum(cost_total) AS cost FROM messages GROUP BY session_file").all() as { f: string; cost: number }[];
      for (const { f, cost } of rows) {
        for (let key = f.replace(/\.jsonl$/, ""); key.length > 1 && dirname(key) !== key; key = dirname(key)) costs.set(key, (costs.get(key) ?? 0) + cost);
      }
    } catch {
      // Database mid-sync or without the table: no costs rather than a failed list.
    }
  }
  cached = { at: now, file, costs };
  return costs;
}

/** Cost of the session stored in `sessionFile`, sub-agents included; 0 when omp recorded none. */
export const costOfSession = (costs: Map<string, number>, sessionFile: string): number => costs.get(sessionFile.replace(/\.jsonl$/, "")) ?? 0;
