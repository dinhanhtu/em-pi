// The spend scan itself: one pass over omp's stats database for the messages of every session a
// routine's steps used (sub-agents included) plus the calls the routine scripts put in the ledger
// (routine-usage.ts), aggregated per routine. The pass takes a second or more on a loaded host, so
// the dashboard server never runs it on its own thread (the multi-second "loop stalled" reports
// named GET /api/stats/routines): a worker (routine-spend-worker.ts) does, and routine-spend.ts
// hands out the last result it finished. Tests and the daily summary may call it directly.

import { routineSessions } from "./routine-session-names.ts";
import { ledgerCalls, ledgerPath } from "./routine-usage.ts";
import { openStats, sinceMs, statsAvailable, statsDbPath, type Range } from "./stats.ts";

export interface RoutineSpend {
  routine: string;
  requests: number;
  cost: number;
  tokens: number;
}

/** A scan job: the range to price, with the sources overridden (tests; production defaults are
 *  resolved inside the thread that runs the scan). `key` ties a reply back to the job it answers. */
export interface SpendJob {
  key: string;
  range: Range;
  db?: string;
  ledger?: string;
  sessions?: [string, string][];
}

// An omp session file is `<time>_<id>.jsonl`; its sub-agents sit in a directory named like it.
const FILE_ID = /_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;

export function routineSpend(range: Range, sessions: Map<string, string> = routineSessions(), db = statsDbPath(), ledger = ledgerPath(), now = Date.now()): RoutineSpend[] {
  const since = sinceMs(range, now);
  const by = new Map<string, RoutineSpend>();
  const add = (routine: string, requests: number, cost: number, tokens: number): void => {
    const row = by.get(routine) ?? { routine, requests: 0, cost: 0, tokens: 0 };
    row.requests += requests;
    row.cost += cost;
    row.tokens += tokens;
    by.set(routine, row);
  };
  if (statsAvailable(db)) {
    try {
      const rows = openStats(db)
        .query(`SELECT session_file AS file, count(*) AS n, coalesce(sum(cost_total), 0) AS cost, coalesce(sum(input_tokens + output_tokens + cache_read_tokens + cache_write_tokens), 0) AS tokens FROM messages WHERE timestamp >= ?1 GROUP BY session_file`)
        .all(since) as { file: string; n: number; cost: number; tokens: number }[];
      for (const r of rows) {
        const id = FILE_ID.exec(r.file)?.[1];
        const routine = id ? sessions.get(id) : undefined;
        if (routine) add(routine, r.n, r.cost, r.tokens);
      }
    } catch {
      // a stats database being rewritten: leave omp out this time
    }
  }
  for (const c of ledgerCalls(ledger)) {
    const routine = sessions.get(c.session);
    if (routine && c.at >= since && c.at !== 0) add(routine, 1, c.cost, c.input + c.output + c.cache);
  }
  return [...by.values()].sort((a, b) => b.cost - a.cost || b.tokens - a.tokens);
}
