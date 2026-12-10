// What a routine run cost: tokens and dollars of the omp messages its steps' sessions logged while the run was going. A routine with
// `session: project` shares one session between all its runs, so the session's own total says nothing about one run: the run's
// start and end bound the messages that count. omp logs this itself; agy and claude steps add a line to a ledger the routine's own
// script writes (`.em/agent.sh`: ~/.cache/em-pi/agent-usage.jsonl, or $EM_AGENT_USAGE), summed in the same way.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { routinesStateDir } from "./gates.ts";
import { NAME_RE } from "./routine-runs.ts";
import { UUID_RE } from "./sessions.ts";
import { openStats, statsAvailable, statsDbPath } from "./stats.ts";

export interface RunUsage {
  input: number;
  output: number;
  /** Cache reads and writes. */
  cache: number;
  cost: number;
}

const SLACK_MS = 10_000; // the last reply is logged a moment after the step is marked done
const filePart = (s: string): string => s.replace(/[^A-Za-z0-9\-_@.]/g, "_");

/** The omp session ids a run's steps used, once each. */
export function runSessionIds(routine: string, key: string, dir = routinesStateDir()): string[] {
  if (!NAME_RE.test(routine)) return [];
  try {
    const o = JSON.parse(readFileSync(join(dir, "runs", routine, `${filePart(key)}.json`), "utf8")) as { steps?: Record<string, { session?: unknown }> };
    return [...new Set(Object.values(o.steps ?? {}).map((s) => s.session).filter((s): s is string => typeof s === "string" && UUID_RE.test(s)))];
  } catch {
    return [];
  }
}

export const ledgerPath = (): string => process.env.EM_AGENT_USAGE ?? join(homedir(), ".cache", "em-pi", "agent-usage.jsonl");

export interface LedgerCall extends RunUsage {
  at: number;
  session: string;
}

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** The calls agy and claude steps logged, one each. agy reports the whole conversation's totals so far on every call, so a line that
 * names its conversation is turned into what that call added; summing the raw lines counted each early token once per later call. */
export function ledgerCalls(file: string): LedgerCall[] {
  let text = "";
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return [];
  }
  const seen = new Map<string, RunUsage>();
  const calls: LedgerCall[] = [];
  for (const line of text.split("\n")) {
    try {
      const e = JSON.parse(line) as { at?: unknown; session?: unknown; conversation?: unknown; input?: unknown; output?: unknown; cache?: unknown; cost?: unknown };
      if (typeof e.at !== "number" || typeof e.session !== "string") continue;
      const now: RunUsage = { input: num(e.input), output: num(e.output), cache: num(e.cache), cost: num(e.cost) };
      const before = typeof e.conversation === "string" ? seen.get(e.conversation) : undefined;
      if (typeof e.conversation === "string") seen.set(e.conversation, now);
      // A total that went down is a new conversation under the same id: its numbers are all new.
      const since = (k: keyof RunUsage): number => (before && now[k] >= before[k] ? now[k] - before[k] : now[k]);
      calls.push({ at: e.at, session: e.session, input: since("input"), output: since("output"), cache: since("cache"), cost: since("cost") });
    } catch {
      // a half-written last line
    }
  }
  return calls;
}

/** The calls of agy or claude the run's sessions made inside the window, from the ledger the routine script keeps. */
function ledgerUsage(ids: string[], from: number, to: number, file: string): RunUsage | null {
  const sum: RunUsage = { input: 0, output: 0, cache: 0, cost: 0 };
  let n = 0;
  for (const c of ledgerCalls(file)) {
    if (c.at < from || c.at > to || !ids.includes(c.session)) continue;
    sum.input += c.input;
    sum.output += c.output;
    sum.cache += c.cache;
    sum.cost += c.cost;
    n++;
  }
  return n > 0 ? sum : null;
}

/** Null when nothing was logged for the run (a run that never reached an agent, or no stats and no ledger). */
export function runUsage(ids: string[], started: string, finished: string | null, db = statsDbPath(), now = Date.now(), ledger = ledgerPath()): RunUsage | null {
  const from = Date.parse(started);
  if (!ids.length || !Number.isFinite(from)) return null;
  const to = (finished ? Date.parse(finished) : now) + SLACK_MS;
  if (!Number.isFinite(to)) return null;
  const own = ledgerUsage(ids, from, to, ledger);
  const omp = ompUsage(ids, from, to, db);
  if (!own || !omp) return own ?? omp;
  return { input: own.input + omp.input, output: own.output + omp.output, cache: own.cache + omp.cache, cost: own.cost + omp.cost };
}

function ompUsage(ids: string[], from: number, to: number, db: string): RunUsage | null {
  if (!statsAvailable(db)) return null;
  try {
    // A session's sub-agents log under a directory named like its file, so the id matches either.
    const where = ids.map(() => "session_file LIKE ? ESCAPE '\\'").join(" OR ");
    const row = openStats(db)
      .query(`SELECT coalesce(sum(input_tokens), 0) AS input, coalesce(sum(output_tokens), 0) AS output, coalesce(sum(cache_read_tokens + cache_write_tokens), 0) AS cache, coalesce(sum(cost_total), 0) AS cost, count(*) AS n FROM messages WHERE (${where}) AND timestamp BETWEEN ? AND ?`)
      .get(...ids.map((id) => `%\\_${id}%`), from, to) as (RunUsage & { n: number }) | null;
    return row && row.n > 0 ? { input: row.input, output: row.output, cache: row.cache, cost: row.cost } : null;
  } catch {
    return null;
  }
}
