// Total cost and tokens of each omp session, summed from omp's stats database. A session's
// sub-agents log to files under a directory named like the session file, so a message
// counts toward every ancestor path and a session looks itself up by its own path.

import { dirname } from "node:path";
import { openStats, statsAvailable, statsDbPath } from "./stats.ts";

const TTL_MS = 30_000;
export interface Totals {
  cost: number;
  tokens: number;
  input: number;
  output: number;
  model?: string; // the session's own, not its sub-agents'
  provider?: string; // that model's provider (omp's id, e.g. alibaba-token-plan)
}
let cached: { at: number; file: string; totals: Map<string, Totals> } | null = null;

export function sessionTotals(file = statsDbPath(), now = Date.now()): Map<string, Totals> {
  if (cached && cached.file === file && now - cached.at < TTL_MS) return cached.totals;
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
  cached = { at: now, file, totals };
  return totals;
}

/** Totals of the session stored in `sessionFile`, sub-agents included; zeros when omp recorded none. */
export const totalsOfSession = (totals: Map<string, Totals>, sessionFile: string): Totals => totals.get(sessionFile.replace(/\.jsonl$/, "")) ?? { cost: 0, tokens: 0, input: 0, output: 0 };
