// The report pass itself: one source's numbers, read from omp's stats database or from the
// agent's own session files. omp's queries run over hundreds of MB and the agy and Claude Code
// reads re-parse the files every working agent keeps writing, so a pass takes a second or more;
// stats-summary.ts has it done on a worker thread (stats-report-worker.ts), as the session
// totals and routine spend scans did, to keep those seconds off the server's event loop.

import { readAgyUsage } from "./agy-usage.ts";
import { readClaudeUsage } from "./claude-usage.ts";
import { ALIBABA, buildReport, statsAvailable, type Range, type StatsReport } from "./stats.ts";
import { buildTokenReport } from "./token-stats.ts";
import type { ReportSource } from "./stats-summary.ts";

/** A pass job: the source to report; `key` ties the reply back to the caller's cache entry. */
export interface ReportJob {
  key: string;
  source: ReportSource;
  range: Range;
  /** The variables that pick the files to read; a worker takes the environment of its spawn, so a process that changes them afterwards (the tests do) must hand them over per job. */
  env?: Record<string, string | undefined>;
}

/** The finished pass, or `failed` when the database or a file was mid-rewrite (the caller keeps its last report). */
export interface ReportReply {
  key: string;
  report?: StatsReport | null;
  failed?: boolean;
}

/** One source's report for a range; null when omp has no stats database yet. */
export async function reportNow(source: ReportSource, range: Range): Promise<StatsReport | null> {
  if (source === "agy") return buildTokenReport("agy", range, readAgyUsage());
  if (source === "claude") return buildTokenReport("claude", range, await readClaudeUsage());
  if (!statsAvailable()) return null;
  return buildReport(range, undefined, undefined, source === "alibaba" ? ALIBABA : null);
}
