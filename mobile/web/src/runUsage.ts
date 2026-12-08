import { compact, money } from "./logic.ts";

/** What omp logged for a run's sessions while the run went on; null when it logged nothing (another agent, or nothing reached it). */
export interface RunUsage {
  input: number;
  output: number;
  cache: number;
  cost: number;
}

/** "in 2.1M · out 80K · cache 45M · $1.42", the tokens read fresh, written and re-read from the cache, then the cost. */
export const usageLine = (u: RunUsage | null | undefined): string =>
  u ? [`in ${compact(u.input)}`, `out ${compact(u.output)}`, ...(u.cache > 0 ? [`cache ${compact(u.cache)}`] : []), ...(u.cost > 0 ? [money(u.cost)] : [])].join(" \u00b7 ") : "";
