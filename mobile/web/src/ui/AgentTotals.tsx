import { useState } from "react";
import { usePoll } from "../hooks.ts";
import { compact, money, sumTotals, totalsNote, totalsSummary } from "../logic.ts";
import { totalsVersus } from "../statsCompare.ts";
import { ChevronIcon } from "./icons.tsx";
import type { AgentTotal, StatsRange, StatsSource } from "../types.ts";

const NAMES: Record<StatsSource, string> = { omp: "omp", agy: "agy", claude: "Claude", alibaba: "\u21b3 Alibaba" };

interface Props {
  range: StatsRange;
  selected?: StatsSource;
  onSelect: (source: StatsSource) => void;
}

interface Summary {
  range: StatsRange;
  agents: AgentTotal[];
  alibaba: AgentTotal | null;
}

/** Requests, cost and tokens per agent for the chosen range; tap a row to open its details below. */
export function AgentTotals({ range, selected, onSelect }: Props) {
  const { data } = usePoll<Summary>(`/api/stats/summary?range=${range}`, 60000);
  if (data?.range !== range) return null;
  return <TotalsTable data={data} selected={selected} onSelect={onSelect} />;
}

/** The table itself, for a caller that already holds the summary (UsageToday opens it under its line). */
function TotalsTable({ data, selected, onSelect }: { data: Summary; selected?: StatsSource; onSelect: (source: StatsSource) => void }) {
  const { range, agents } = data;
  const all = sumTotals(agents);
  const versus = totalsVersus(agents, range);
  return (
    <section className="agent-totals" aria-label="Totals per agent">
      <div className="agent-totals-row head" aria-hidden="true">
        <span />
        <span>Requests</span>
        <span>Cost</span>
        <span>Tokens</span>
      </div>
      {agents.map((a) => (
        <button key={a.source} className="agent-totals-row" data-track="Stats source" aria-pressed={selected === undefined ? undefined : selected === a.source} onClick={() => onSelect(a.source)}>
          <span className="agent-totals-name">{NAMES[a.source]}</span>
          <span>{a.available ? compact(a.requests) : "–"}</span>
          <span>{!a.available ? "–" : a.cost === null ? "n/a" : money(a.cost)}</span>
          <span>{a.available ? compact(a.tokens) : "–"}</span>
        </button>
      ))}
      {data?.alibaba && (
        // A slice of omp's row, so it stays out of the "All" sum below.
        <button className="agent-totals-row slice" data-track="Stats source" aria-pressed={selected === undefined ? undefined : selected === "alibaba"} onClick={() => onSelect("alibaba")}>
          <span className="agent-totals-name">{NAMES.alibaba}</span>
          <span>{compact(data.alibaba.requests)}</span>
          <span>plan</span>
          <span>{compact(data.alibaba.tokens)}</span>
        </button>
      )}
      {agents.filter((a) => a.available).length > 1 && (
        <div className="agent-totals-row total">
          <span className="agent-totals-name">All</span>
          <span>{compact(all.requests)}</span>
          <span>{money(all.cost)}{all.costMissing ? "*" : ""}</span>
          <span>{compact(all.tokens)}</span>
        </div>
      )}
      {versus && <div className="agent-totals-note">{versus}</div>}
      <div className="agent-totals-note">{totalsNote(all.costMissing)}</div>
    </section>
  );
}

/** Today's totals on one line: on Tasks the full table pushed the tasks down, so a tap opens the per-agent table under it and Stats stays one more tap away. */
export function UsageToday({ onOpen }: { onOpen: () => void }) {
  const { data } = usePoll<Summary>("/api/stats/summary?range=today", 60000);
  const [open, setOpen] = useState(false);
  if (data?.range !== "today") return null;
  return (
    <>
      <button className="usage-today" data-track="Agents today" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span><span className="usage-today-label">Agents today</span> {totalsSummary(data.agents)}</span>
        <span className={`usage-today-more${open ? " open" : ""}`}><ChevronIcon /></span>
      </button>
      {open && (
        <>
          <TotalsTable data={data} onSelect={onOpen} />
          <button className="chip-btn usage-today-stats" data-track="Open Stats" onClick={onOpen}>Open Stats</button>
        </>
      )}
    </>
  );
}
