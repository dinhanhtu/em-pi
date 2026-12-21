import { versusBefore } from "../web/src/statsCompare.ts";
import type { AgentTotal, StatsRange } from "../web/src/types.ts";

/**
 * "Cost +25% vs the 7 days before" for every agent on the screen together, as the phone's Stats tiles say it. Cost leads; it
 * falls back to tokens when no agent shown records a price. Null when the range has no earlier stretch or nothing in it.
 */
export function totalsVersus(agents: AgentTotal[], range: StatsRange): string | null {
  const live = agents.filter((a) => a.available && a.before);
  if (live.length === 0) return null;
  const priced = live.filter((a) => a.cost !== null);
  const sum = (rows: AgentTotal[], pick: (a: AgentTotal) => number) => rows.reduce((n, a) => n + pick(a), 0);
  const cost = versusBefore(range, sum(priced, (a) => a.cost ?? 0), { requests: 0, cost: sum(priced, (a) => a.before!.cost ?? 0), tokens: 0 }, "cost");
  if (cost) return `Cost ${cost}`;
  const tokens = versusBefore(range, sum(live, (a) => a.tokens), { requests: 0, cost: 0, tokens: sum(live, (a) => a.before!.tokens) }, "tokens");
  return tokens && `Tokens ${tokens}`;
}
