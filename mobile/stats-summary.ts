// One report per agent source, and the all-agents summary the Stats page shows at the top.
// A pass runs six scans over omp's stats database (hundreds of MB, a second on this host) or
// re-parses the session files of every working agy and Claude Code agent; done on the server's
// own thread it froze every open request per Stats poll (the "loop stalled" journal lines named
// GET /api/stats/summary), so the pass runs in a worker thread (stats-report-worker.ts) like the
// session totals (b375b8d) and routine spend (4aea4b4) scans. Each source's last report is served
// for half a minute: the first caller of a key waits for its pass — off this thread, so the loop
// stays free — and an aged report is served as-is while a fresh pass runs behind it.

import { refreshStats, statsAvailable, type Range, type StatsReport } from "./stats.ts";
import { reportNow, type ReportJob, type ReportReply } from "./stats-report-scan.ts";

export const SOURCES = ["omp", "agy", "claude"] as const;
export type Source = (typeof SOURCES)[number];
/** What /api/stats can report: the agents, plus the Alibaba Token Plan, a slice of omp (so it is not summed with the agents). */
export type ReportSource = Source | "alibaba";
export const isSource = (v: unknown): v is ReportSource => v === "alibaba" || (typeof v === "string" && (SOURCES as readonly string[]).includes(v));

const TTL_MS = 30_000;

let cached = new Map<string, { at: number; report: StatsReport | null }>();
let worker: Worker | null = null;
const running = new Map<string, Promise<StatsReport | null>>(); // one pass per key; its callers share the answer
const pending = new Map<string, () => void>(); // wakes the waiter when a job's reply lands
let dead = false; // a worker that died once is not resurrected per request

const getWorker = (): Worker | null => {
  if (!dead && !worker) {
    try {
      worker = new Worker(new URL("./stats-report-worker.ts", import.meta.url));
      worker.onmessage = (e: MessageEvent<ReportReply>) => {
        if (!e.data.failed) cached.set(e.data.key, { at: Date.now(), report: e.data.report ?? null });
        pending.get(e.data.key)?.();
      };
      worker.onerror = () => {
        dead = true;
        void worker?.terminate();
        worker = null;
        for (const wake of pending.values()) wake(); // waiters answer with what is cached; the next pass scans here
        pending.clear();
      };
      worker.unref(); // a scanning thread must not hold the server open at exit
    } catch {
      dead = true;
      worker = null;
    }
  }
  return worker;
};

// The environment the scan reads its files from; a worker inherits it at spawn, so the live
// values travel with every job (the tests move these after the server started).
const jobEnv = (): Record<string, string | undefined> => ({ OMP_STATS_DB: process.env.OMP_STATS_DB, CLAUDE_DIR: process.env.CLAUDE_DIR, AGY_DIR: process.env.AGY_DIR });

/** Build one source's report off-loop (or here when no worker can run) and keep it as the answer. */
async function build(job: ReportJob): Promise<StatsReport | null> {
  const ompBacked = job.source === "omp" || job.source === "alibaba";
  try {
    if (ompBacked && !statsAvailable()) cached.set(job.key, { at: Date.now(), report: null }); // no database yet: not even worth spawning the sync
    else {
      if (ompBacked) await refreshStats(); // the new messages must be in the database before it is read
      const w = getWorker();
      if (w) {
        const { promise, resolve } = Promise.withResolvers<void>();
        pending.set(job.key, resolve);
        w.postMessage({ ...job, env: jobEnv() });
        await promise;
      } else cached.set(job.key, { at: Date.now(), report: await reportNow(job.source, job.range) }); // no worker thread: this one pays for the pass
    }
  } catch {
    // a file mid-rewrite, or a worker that died: answer with the last report that finished
  } finally {
    pending.delete(job.key);
    running.delete(job.key);
  }
  return cached.get(job.key)?.report ?? null;
}

/** The full report for one source; null when that source has nothing to report. */
export function reportFor(source: ReportSource, range: Range, now = Date.now()): Promise<StatsReport | null> {
  const key = `${source}:${range}`;
  const hit = cached.get(key);
  if (hit && now - hit.at < TTL_MS) return Promise.resolve(hit.report);
  const flight = running.get(key);
  if (flight) return hit ? Promise.resolve(hit.report) : flight;
  const p = build({ key, source, range });
  running.set(key, p); // build only deletes this after its first await, so a caller racing it joins the pass
  return hit ? Promise.resolve(hit.report) : p; // an aged report is served as-is while the pass runs behind it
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
