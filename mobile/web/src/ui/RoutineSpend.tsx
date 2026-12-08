import { usePoll } from "../hooks.ts";
import { compact, money } from "../logic.ts";
import type { StatsRange } from "../types.ts";

interface Spend {
  routine: string;
  requests: number;
  cost: number;
  tokens: number;
}

/** What each routine's agents spent in the range, so a routine that eats the day's budget shows by name. */
export function RoutineSpend({ range }: { range: StatsRange }) {
  const { data } = usePoll<{ range: StatsRange; routines: Spend[] }>(`/api/stats/routines?range=${range}`, 60000);
  const rows = data?.range === range ? data.routines : null;
  if (!rows?.length) return null;
  return (
    <section className="agent-totals" aria-label="Spend per routine">
      <div className="agent-totals-row head" aria-hidden="true">
        <span>Routines</span>
        <span>Requests</span>
        <span>Cost</span>
        <span>Tokens</span>
      </div>
      {rows.map((r) => (
        <div key={r.routine} className="agent-totals-row">
          <span className="agent-totals-name">{r.routine}</span>
          <span>{compact(r.requests)}</span>
          <span>{r.cost > 0 ? money(r.cost) : "n/a"}</span>
          <span>{compact(r.tokens)}</span>
        </div>
      ))}
    </section>
  );
}
