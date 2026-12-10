// GET /api/stats/routines?range=today|7d|30d|all -> {ok, range, routines: [{routine, requests, cost, tokens}]}: what each routine's agent
// sessions spent in the range, most expensive first. omp's own stats database gives the messages of every session a routine's steps
// used (sub-agents included); agy and Claude Code steps add the calls their routine script put in the ledger (routine-usage.ts).

import { isAuthed } from "./auth.ts";
import { routineSessions } from "./routine-session-names.ts";
import { ledgerCalls, ledgerPath } from "./routine-usage.ts";
import { ttlCache } from "./ttl-cache.ts";
import { isRange, openStats, refreshStats, sinceMs, statsAvailable, statsDbPath, type Range } from "./stats.ts";

export interface RoutineSpend {
  routine: string;
  requests: number;
  cost: number;
  tokens: number;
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

// Every routine card on the phone asks for today and the week, a minute apart: one scan answers them all.
const spendOf = ttlCache<RoutineSpend[]>(30_000);

export async function handleRoutineSpend(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname !== "/api/stats/routines" || req.method !== "GET") return null;
  if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const range = url.searchParams.get("range") ?? "7d";
  if (!isRange(range)) return Response.json({ ok: false, error: "range must be today, 7d, 30d or all" }, { status: 400 });
  await refreshStats(1500);
  return Response.json({ ok: true, range, routines: spendOf(range, () => routineSpend(range)) });
}
