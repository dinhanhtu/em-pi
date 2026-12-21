// One report per agent source, and the all-agents summary the Stats page shows at the top.

import { readAgyUsage } from "./agy-usage.ts";
import { readClaudeUsage } from "./claude-usage.ts";
import { ALIBABA, buildReport, refreshStats, statsAvailable, type Range, type StatsReport } from "./stats.ts";
import { buildTokenReport } from "./token-stats.ts";
import { ttlCache } from "./ttl-cache.ts";

export const SOURCES = ["omp", "agy", "claude"] as const;
export type Source = (typeof SOURCES)[number];
/** What /api/stats can report: the agents, plus the Alibaba Token Plan, a slice of omp (so it is not summed with the agents). */
export type ReportSource = Source | "alibaba";
export const isSource = (v: unknown): v is ReportSource => v === "alibaba" || (typeof v === "string" && (SOURCES as readonly string[]).includes(v));

const ompReport = ttlCache<StatsReport>(30_000);

/** The full report for one source; null when omp has no stats database yet. */
export async function reportFor(source: ReportSource, range: Range): Promise<StatsReport | null> {
  if (source === "agy") return buildTokenReport("agy", range, readAgyUsage());
  if (source === "claude") return buildTokenReport("claude", range, await readClaudeUsage());
  if (!statsAvailable()) return null;
  await refreshStats();
  const provider = source === "alibaba" ? ALIBABA : null;
  return ompReport(`${range}:${provider}`, () => buildReport(range, undefined, undefined, provider));
}

export interface AgentTotal {
  source: ReportSource;
  available: boolean;
  requests: number;
  cost: number | null; // null: the agent records no price
  tokens: number;
  asOf: number | null;
  /** The same stretch one range earlier; null for "all". */
  before?: { cost: number | null; tokens: number } | null;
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
        before: r.previous && { cost: source === "agy" ? null : r.previous.cost, tokens: r.previous.tokens },
      };
    }),
  );
}

/** The Alibaba Token Plan's share of omp's totals. It has no per-token price, so its cost is null; null too when it saw no request. */
export async function buildAlibaba(range: Range): Promise<AgentTotal | null> {
  const r = await reportFor("alibaba", range).catch(() => null);
  if (!r || r.overall.requests === 0) return null;
  const o = r.overall;
  return { source: "alibaba", available: true, requests: o.requests, cost: null, tokens: o.input + o.output + o.cacheRead + o.cacheWrite, asOf: r.asOf };
}
