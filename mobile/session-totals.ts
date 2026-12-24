// Total cost and tokens of each omp session, served from the last scan of omp's stats database.
// A full pass (session-totals-scan.ts) takes a second or more, and on this server's own thread it
// froze every open request for its duration (the multi-second "loop stalled" reports), so the pass
// runs in a worker thread: callers always get the last finished result at once, empty until the
// first pass lands, and at most one rescan is in flight. A session's sub-agents log to files under
// a directory named like the session file, so a message counts toward every ancestor path and a
// session looks itself up by its own path (the scan does the rollup).

import { readTotals, type Totals } from "./session-totals-scan.ts";
import { statsDbPath } from "./stats.ts";

const TTL_MS = 30_000;
export type { Totals };

interface Reply {
  file: string;
  totals: [string, Totals][];
}

let cached: { at: number; file: string; totals: Map<string, Totals> } | null = null;
let worker: Worker | null = null;
let running = false; // the scan thread answers within a second; the next caller shares its result
let dead = false; // a worker that died once is not resurrected per request

/** Run the scan on this thread instead: slower than a background pass, but the totals still come. */
function scanHere(file: string, now: number): Map<string, Totals> {
  const totals = readTotals(file);
  cached = { at: now, file, totals };
  return totals;
}

const getWorker = (): Worker | null => {
  if (!dead && !worker) {
    try {
      worker = new Worker(new URL("./session-totals-worker.ts", import.meta.url));
      worker.onmessage = (e: MessageEvent<Reply>) => {
        running = false;
        cached = { at: Date.now(), file: e.data.file, totals: new Map(e.data.totals) };
      };
      worker.onerror = () => {
        dead = true;
        running = false;
        void worker?.terminate();
        worker = null;
      };
      worker.unref(); // a scanning thread must not hold the server open at exit
    } catch {
      dead = true;
      worker = null;
    }
  }
  return worker;
};

/** The last scanned totals; a stale one triggers a background rescan but is served as-is. */
export function sessionTotals(file = statsDbPath(), now = Date.now()): Map<string, Totals> {
  if (cached && cached.file === file && now - cached.at < TTL_MS) return cached.totals;
  const w = getWorker();
  if (!w) return scanHere(file, now);
  if (!running) {
    running = true;
    w.postMessage({ file });
  }
  return cached && cached.file === file ? cached.totals : new Map<string, Totals>();
}

/** Totals of the session stored in `sessionFile`, sub-agents included; zeros when omp recorded none. */
export const totalsOfSession = (totals: Map<string, Totals>, sessionFile: string): Totals =>
  totals.get(sessionFile.replace(/\.jsonl$/, "")) ?? { cost: 0, tokens: 0, input: 0, output: 0 };
