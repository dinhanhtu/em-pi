// One report per agent source, and the all-agents summary the Stats page shows at the top.

import { readAgyUsage } from "./agy-usage.ts";
import { readClaudeUsage } from "./claude-usage.ts";
import { buildReport, refreshStats, statsAvailable, type Range, type StatsReport } from "./stats.ts";
import { buildTokenReport } from "./token-stats.ts";
import { ttlCache } from "./ttl-cache.ts";

export const SOURCES = ["omp", "agy", "claude"] as const;
export type Source = (typeof SOURCES)[number];
export const isSource = (v: unknown): v is Source => typeof v === "string" && (SOURCES as readonly string[]).includes(v);

const ompReport = ttlCache<StatsReport>(30_000);

/** The full report for one source; null when omp has no stats database yet. */
export async function reportFor(source: Source, range: Range): Promise<StatsReport | null> {
  if (source === "agy") return buildTokenReport("agy", range, readAgyUsage());
  if (source === "claude") return buildTokenReport("claude", range, await readClaudeUsage());
  if (!statsAvailable()) return null;
  await refreshStats();
  return ompReport(range, () => buildReport(range));
}

export interface AgentTotal {
  source: Source;
  available: boolean;
  requests: number;
  cost: number | null; // null: the agent records no price
  tokens: number;
  asOf: number | null;
}

export async function buildSummary(range: Range): Promise<AgentTotal[]> {
  return Promise.all(
    SOURCES.map(async (source): Promise<AgentTotal> => {
      const r = await reportFor(source, range).catch(() => null);
      if (!r) return { source, available: false, requests: 0, cost: null, tokens: 0, asOf: null };
      const o = r.overall;
      return {
        source,
        available: true,
        requests: o.requests,
        cost: source === "agy" ? null : o.cost,
        tokens: o.input + o.output + o.cacheRead + o.cacheWrite,
        asOf: r.asOf,
      };
    }),
  );
}
