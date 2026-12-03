import { usePoll } from "../hooks.ts";
import { compact, money } from "../logic.ts";
import type { AgentTotal, StatsRange, StatsSource } from "../types.ts";

const NAMES: Record<StatsSource, string> = { omp: "omp", agy: "agy", claude: "Claude" };

interface Props {
  range: StatsRange;
  selected?: StatsSource;
  onSelect: (source: StatsSource) => void;
}

/** Requests, cost and tokens per agent for the chosen range; tap a row to open its details below. */
export function AgentTotals({ range, selected, onSelect }: Props) {
  const { data } = usePoll<{ range: StatsRange; agents: AgentTotal[] }>(`/api/stats/summary?range=${range}`, 60000);
  const agents = data?.range === range ? data.agents : null;
  if (!agents) return null;
  return (
    <section className="agent-totals" aria-label="Totals per agent">
      <div className="agent-totals-row head" aria-hidden="true">
        <span />
        <span>Requests</span>
        <span>Cost</span>
        <span>Tokens</span>
      </div>
      {agents.map((a) => (
        <button key={a.source} className="agent-totals-row" aria-pressed={selected === undefined ? undefined : selected === a.source} onClick={() => onSelect(a.source)}>
          <span className="agent-totals-name">{NAMES[a.source]}</span>
          <span>{a.available ? compact(a.requests) : "–"}</span>
          <span>{!a.available ? "–" : a.cost === null ? "n/a" : money(a.cost)}</span>
          <span>{a.available ? compact(a.tokens) : "–"}</span>
        </button>
      ))}
    </section>
  );
}
