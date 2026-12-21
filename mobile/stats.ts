// Usage statistics from omp's own stats database (~/.omp/stats.db), the data behind
// `omp stats`. Opened read-only; an incremental `omp stats --summary` (about 1 s) keeps it
// current. Costs are omp's API-equivalent estimates, not what a subscription bills.

import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** Read on each call so a test or a restarted service can point at another database. */
export const statsDbPath = (): string => process.env.OMP_STATS_DB ?? join(homedir(), ".omp", "stats.db");
export const RANGES = ["today", "7d", "30d", "all"] as const;
export type Range = (typeof RANGES)[number];

export interface Totals {
  requests: number;
  errors: number;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  cost: number;
}
export interface Group extends Totals {
  name: string;
}
/** omp's provider id for the Alibaba Token Plan; its requests are a slice of omp's, priced by a flat monthly plan. */
export const ALIBABA = "alibaba-token-plan";

export interface StatsReport {
  source: "omp" | "agy" | "claude" | "alibaba";
  range: Range;
  asOf: number | null; // newest request, unix ms
  overall: Totals & { cacheRate: number; avgTtftMs: number | null; tokensPerSecond: number | null };
  byModel: Group[];
  byFolder: Group[];
  series: { label: string; requests: number; cost: number; tokens: number }[];
  /** The same stretch one range earlier (null for "all"), for the "vs before" line on the tiles. */
  previous: Previous | null;
}

export interface Previous {
  requests: number;
  cost: number;
  tokens: number;
}

export const isRange = (v: unknown): v is Range => typeof v === "string" && (RANGES as readonly string[]).includes(v);

export function sinceMs(range: Range, now = Date.now()): number {
  if (range === "all") return 0;
  if (range === "7d") return now - 7 * 86_400_000;
  if (range === "30d") return now - 30 * 86_400_000;
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/**
 * The stretch of equal length just before `range`, cut at the same point in it, so a half-finished day is held against the same
 * hours of yesterday and not all of it. A day is 24 hours here; the hour a clock change shifts is not worth a calendar.
 */
export function previousWindow(range: Range, now = Date.now()): [from: number, to: number] | null {
  if (range === "all") return null;
  const span = (range === "today" ? 1 : range === "7d" ? 7 : 30) * 86_400_000;
  return [sinceMs(range, now) - span, now - span];
}

const SUMS = `count(*) AS requests, coalesce(sum(stop_reason = 'error'), 0) AS errors,
  coalesce(sum(input_tokens), 0) AS input, coalesce(sum(output_tokens), 0) AS output,
  coalesce(sum(cache_read_tokens), 0) AS cacheRead, coalesce(sum(cache_write_tokens), 0) AS cacheWrite,
  coalesce(sum(cost_total), 0) AS cost`;

const dbs = new Map<string, Database>();
export function openStats(file: string): Database {
  let conn = dbs.get(file);
  if (!conn) dbs.set(file, (conn = new Database(file, { readonly: true })));
  return conn;
}

/** `provider` narrows the report to one omp provider; without it every provider counts. */
export function buildReport(range: Range, file = statsDbPath(), now = Date.now(), provider: string | null = null): StatsReport {
  const conn = openStats(file);
  const since = sinceMs(range, now);
  // The provider column is only touched when asked for, so a stats database without it still serves the unfiltered report.
  const here = provider === null ? "timestamp >= ?1 AND ?2 IS NULL" : "timestamp >= ?1 AND provider = ?2";
  const group = (col: "model" | "folder"): Group[] =>
    conn.query(`SELECT ${col} AS name, ${SUMS} FROM messages WHERE ${here} GROUP BY ${col} ORDER BY cost DESC, sum(input_tokens + output_tokens + cache_read_tokens + cache_write_tokens) DESC LIMIT 8`).all(since, provider) as Group[];
  const totals = conn.query(`SELECT ${SUMS}, max(timestamp) AS asOf FROM messages WHERE ${here}`).get(since, provider) as Totals & { asOf: number | null };
  const speed = conn
    .query(`SELECT avg(CASE WHEN ttft > 0 THEN ttft END) AS ttft, sum(output_tokens) * 1000.0 / nullif(sum(duration), 0) AS tps FROM messages WHERE ${here} AND duration > 0 AND output_tokens > 0`)
    .get(since, provider) as { ttft: number | null; tps: number | null };
  // Today is hourly, longer ranges daily; both in the server's local time.
  const bucket = range === "today" ? "%H:00" : "%m-%d";
  const series = conn
    .query(`SELECT strftime('${bucket}', timestamp / 1000, 'unixepoch', 'localtime') AS label, count(*) AS requests, coalesce(sum(cost_total), 0) AS cost, coalesce(sum(input_tokens + output_tokens + cache_read_tokens + cache_write_tokens), 0) AS tokens FROM messages WHERE ${here} GROUP BY label ORDER BY min(timestamp)`)
    .all(since, provider) as StatsReport["series"];
  const window = previousWindow(range, now);
  const previous = window
    ? (conn
        .query(`SELECT count(*) AS requests, coalesce(sum(cost_total), 0) AS cost, coalesce(sum(input_tokens + output_tokens + cache_read_tokens + cache_write_tokens), 0) AS tokens FROM messages WHERE ${here} AND timestamp < ?3`)
        .get(window[0], provider, window[1]) as Previous)
    : null;
  const cacheBase = totals.input + totals.cacheRead;
  return {
    source: provider === ALIBABA ? "alibaba" : "omp",
    range,
    asOf: totals.asOf,
    overall: { ...totals, cacheRate: cacheBase > 0 ? totals.cacheRead / cacheBase : 0, avgTtftMs: speed.ttft, tokensPerSecond: speed.tps },
    byModel: group("model"),
    byFolder: group("folder"),
    series: range === "all" ? series.slice(-60) : series,
    previous,
  };
}

let lastSync = 0;
/** Runs an incremental omp sync at most once a minute; gives up waiting after `waitMs` and serves what is there. */
export async function refreshStats(waitMs = 3000, now = Date.now()): Promise<void> {
  if (now - lastSync < 60_000) return;
  lastSync = now;
  try {
    const proc = Bun.spawn(["omp", "stats", "--summary"], { stdout: "ignore", stderr: "ignore" });
    const timer = setTimeout(() => proc.kill(), 120_000);
    const done = proc.exited.finally(() => clearTimeout(timer));
    await Promise.race([done, new Promise((r) => setTimeout(r, waitMs))]);
  } catch {
    // omp not on PATH: the existing database is still useful.
  }
}

export const statsAvailable = (file = statsDbPath()): boolean => existsSync(file);
