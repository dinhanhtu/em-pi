import { usePoll } from "../hooks.ts";
import { compact, money } from "../logic.ts";
import type { StatsRange } from "../types.ts";

interface Spend {
  routine: string;
  requests: number;
  cost: number;
  tokens: number;
}

/** What each routine's agents spent in the range; tap a row to jump to that routine's sessions. */
export function RoutineSpend({ range, onSelect }: { range: StatsRange; onSelect?: (routine: string) => void }) {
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
        <button key={r.routine} className="agent-totals-row" data-track="Show a routine's sessions" title={`Show ${r.routine} sessions`} onClick={() => onSelect?.(r.routine)}>
          <span className="agent-totals-name">{r.routine}</span>
          <span>{compact(r.requests)}</span>
          <span>{r.cost > 0 ? money(r.cost) : "n/a"}</span>
          <span>{compact(r.tokens)}</span>
        </button>
      ))}
    </section>
  );
}
