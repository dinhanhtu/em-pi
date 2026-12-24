// The totals scan itself: one pass over omp's stats database, summing every message into its
// session and rolling a session's sub-agent directories into the session above them. The pass
// takes a second or more, so the dashboard server never runs it on its own thread: a worker
// (session-totals-worker.ts) does, and session-totals.ts hands out the last result it finished.
// Tests and one-off scripts may call it directly.

import { dirname } from "node:path";
import { openStats, statsAvailable, statsDbPath } from "./stats.ts";

export interface Totals {
  cost: number;
  tokens: number;
  input: number;
  output: number;
  model?: string; // the session's own, not its sub-agents'
  provider?: string; // that model's provider (omp's id, e.g. alibaba-token-plan)
}

/** Every session's totals, sub-agents counted in each ancestor path; empty when there is no database. */
export function readTotals(file = statsDbPath()): Map<string, Totals> {
  const totals = new Map<string, Totals>();
  if (statsAvailable(file)) {
    try {
      const db = openStats(file);
      const rows = db.query("SELECT session_file AS f, sum(cost_total) AS cost, sum(input_tokens + output_tokens + cache_read_tokens + cache_write_tokens) AS tokens, sum(input_tokens) AS input, sum(output_tokens) AS output FROM messages GROUP BY session_file").all() as ({ f: string } & Totals)[];
      for (const { f, cost, tokens, input, output } of rows) {
        for (let key = f.replace(/\.jsonl$/, ""); key.length > 1 && dirname(key) !== key; key = dirname(key)) {
          const t = totals.get(key) ?? { cost: 0, tokens: 0, input: 0, output: 0 };
          totals.set(key, { cost: t.cost + cost, tokens: t.tokens + tokens, input: t.input + input, output: t.output + output });
        }
      }
      try {
        // The model most of the session's own messages ran on, and who serves it.
        const hasProvider = (db.query("PRAGMA table_info(messages)").all() as { name: string }[]).some((c) => c.name === "provider");
        const best = new Map<string, { model: string; provider: string; n: number }>();
        for (const m of db.query(`SELECT session_file AS f, model, ${hasProvider ? "provider" : "'' AS provider"}, count(*) AS n FROM messages GROUP BY session_file, model${hasProvider ? ", provider" : ""}`).all() as { f: string; model: string; provider: string; n: number }[]) {
          if (m.model && m.n > (best.get(m.f)?.n ?? 0)) best.set(m.f, { model: m.model, provider: m.provider, n: m.n });
        }
        for (const [f, { model, provider }] of best) {
          const own = totals.get(f.replace(/\.jsonl$/, ""));
          if (own) Object.assign(own, { model, ...(provider ? { provider } : {}) });
        }
      } catch {
        // A database from before omp recorded models: no model, the rest stands.
      }
    } catch {
      // Database mid-sync or without the table: no totals rather than a failed list.
    }
  }
  return totals;
}
