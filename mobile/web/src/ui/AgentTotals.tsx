import { usePoll } from "../hooks.ts";
import { compact, money, sumTotals, totalsSummary } from "../logic.ts";
import { ChevronIcon } from "./icons.tsx";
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
  const all = sumTotals(agents);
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
      {agents.filter((a) => a.available).length > 1 && (
        <div className="agent-totals-row total">
          <span className="agent-totals-name">All</span>
          <span>{compact(all.requests)}</span>
          <span>{money(all.cost)}{all.costMissing ? "*" : ""}</span>
          <span>{compact(all.tokens)}</span>
        </div>
      )}
      {all.costMissing && <div className="agent-totals-note">* leaves out agents with no cost figure (agy is quota-based).</div>}
    </section>
  );
}

/** Today's totals on one line: on Tasks the full table pushed the tasks down, and Stats has the table. */
export function UsageToday({ onOpen }: { onOpen: () => void }) {
  const { data } = usePoll<{ range: StatsRange; agents: AgentTotal[] }>("/api/stats/summary?range=today", 60000);
  if (data?.range !== "today") return null;
  return (
    <button className="usage-today" onClick={onOpen}>
      <span><span className="usage-today-label">Agents today</span> {totalsSummary(data.agents)}</span>
      <span className="usage-today-more">Stats<ChevronIcon /></span>
    </button>
  );
}
