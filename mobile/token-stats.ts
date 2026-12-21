// Token-based usage report in omp's shape, for agents that bill by quota rather than
// per request (agy, Claude Code). Cost is whatever the rows carry: 0 for agy, and for
// Claude Code a session's recorded cost spread over its requests.

import { previousWindow, sinceMs, type Group, type Range, type StatsReport, type Totals } from "./stats.ts";

export interface UsageRow {
  ts: number; // unix ms
  model: string;
  project: string;
  input: number; // uncached prompt tokens
  output: number;
  cacheRead: number;
  cacheWrite?: number;
  cost?: number; // USD, when the agent records one
}

const empty = (): Totals => ({ requests: 0, errors: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0 });
const add = (t: Totals, r: UsageRow): void => {
  t.requests++;
  t.input += r.input;
  t.output += r.output;
  t.cacheRead += r.cacheRead;
  t.cacheWrite += r.cacheWrite ?? 0;
  t.cost += r.cost ?? 0;
};
const tokens = (t: Totals): number => t.input + t.output + t.cacheRead + t.cacheWrite;

function top(rows: UsageRow[], key: (r: UsageRow) => string): Group[] {
  const groups = new Map<string, Group>();
  for (const r of rows) {
    const name = key(r);
    let g = groups.get(name);
    if (!g) groups.set(name, (g = { name, ...empty() }));
    add(g, r);
  }
  return [...groups.values()].sort((a, b) => b.cost - a.cost || tokens(b) - tokens(a)).slice(0, 8);
}

const pad = (n: number): string => String(n).padStart(2, "0");

export function buildTokenReport(source: "agy" | "claude", range: Range, rows: UsageRow[], now = Date.now()): StatsReport {
  const since = sinceMs(range, now);
  const inRange = rows.filter((r) => r.ts >= since).sort((a, b) => a.ts - b.ts);
  const overall = empty();
  const buckets = new Map<string, StatsReport["series"][number]>();
  for (const r of inRange) {
    add(overall, r);
    const d = new Date(r.ts);
    const label = range === "today" ? `${pad(d.getHours())}:00` : `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    let b = buckets.get(label);
    if (!b) buckets.set(label, (b = { label, requests: 0, cost: 0, tokens: 0 }));
    b.requests++;
    b.cost += r.cost ?? 0;
    b.tokens += r.input + r.output + r.cacheRead + (r.cacheWrite ?? 0);
  }
  const base = overall.input + overall.cacheRead + overall.cacheWrite;
  const series = [...buckets.values()];
  const window = previousWindow(range, now);
  const before = empty();
  if (window) for (const r of rows) if (r.ts >= window[0] && r.ts < window[1]) add(before, r);
  return {
    source,
    range,
    asOf: inRange.at(-1)?.ts ?? null,
    overall: { ...overall, cacheRate: base > 0 ? overall.cacheRead / base : 0, avgTtftMs: null, tokensPerSecond: null },
    byModel: top(inRange, (r) => r.model),
    byFolder: top(inRange, (r) => r.project),
    series: range === "all" ? series.slice(-60) : series,
    previous: window ? { requests: before.requests, cost: before.cost, tokens: tokens(before) } : null,
  };
}
