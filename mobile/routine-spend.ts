// GET /api/stats/routines?range=today|7d|30d|all -> {ok, range, routines: [{routine, requests, cost, tokens}]}: what each routine's agent
// sessions spent in the range, most expensive first (routine-spend-scan.ts for the pass itself).
// Every routine card asks for today and the week, a minute apart: one scan per range answers them
// all, and callers are served the last result the scan thread finished — empty until the first
// pass lands, a stale answer kept while a rescan runs behind it, so no request waits on the scan.

import { isAuthed } from "./auth.ts";
import { routineSpend, type RoutineSpend, type SpendJob } from "./routine-spend-scan.ts";
import { isRange, refreshStats } from "./stats.ts";

const TTL_MS = 30_000;

interface Reply {
  key: string;
  spend: RoutineSpend[];
}

let cached = new Map<string, { at: number; spend: RoutineSpend[] }>();
let worker: Worker | null = null;
const running = new Set<string>(); // a job's scan answers within a second; its other callers share the last result
let dead = false; // a worker that died once is not resurrected per request

/** Run the scan on this thread instead: slower than a background pass, but the spend still comes. */
function scanHere(job: SpendJob, now: number): RoutineSpend[] {
  const spend = routineSpend(job.range, job.sessions ? new Map(job.sessions) : undefined, job.db, job.ledger, now);
  cached.set(job.key, { at: now, spend });
  return spend;
}

const getWorker = (): Worker | null => {
  if (!dead && !worker) {
    try {
      worker = new Worker(new URL("./routine-spend-worker.ts", import.meta.url));
      worker.onmessage = (e: MessageEvent<Reply>) => {
        running.delete(e.data.key);
        cached.set(e.data.key, { at: Date.now(), spend: e.data.spend });
      };
      worker.onerror = () => {
        dead = true;
        running.clear();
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

/** The last finished scan of `job`; a stale one triggers a background rescan but is served as-is. */
export function spendOf(job: SpendJob, now = Date.now()): RoutineSpend[] {
  const hit = cached.get(job.key);
  if (hit && now - hit.at < TTL_MS) return hit.spend;
  const w = getWorker();
  if (!w) return scanHere(job, now);
  if (!running.has(job.key)) {
    running.add(job.key);
    w.postMessage(job);
  }
  return hit ? hit.spend : [];
}

export async function handleRoutineSpend(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname !== "/api/stats/routines" || req.method !== "GET") return null;
  if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const range = url.searchParams.get("range") ?? "7d";
  if (!isRange(range)) return Response.json({ ok: false, error: "range must be today, 7d, 30d or all" }, { status: 400 });
  await refreshStats(1500);
  return Response.json({ ok: true, range, routines: spendOf({ key: range, range }) });
}
