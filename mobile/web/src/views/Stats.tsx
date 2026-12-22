import { useState } from "react";
import { usePoll, useStoredChoice } from "../hooks.ts";
import { agoLabel, compact, folderLabel, money, rankSub } from "../logic.ts";
import { go } from "../router.ts";
import { saveRoutineFilter } from "../sessionFilter.ts";
import { shareLabel, versusBefore } from "../statsCompare.ts";
import type { StatsGroup, StatsRange, StatsReport, StatsSource } from "../types.ts";
import { AgentTotals } from "../ui/AgentTotals.tsx";
import { RoutineSpend } from "../ui/RoutineSpend.tsx";
import { QuotaStrip } from "../ui/QuotaStrip.tsx";
import { SystemStrip } from "../ui/SystemStrip.tsx";
import { UsageCard } from "../ui/UsageCard.tsx";

const RANGES = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "all", label: "All" },
] as const satisfies readonly { id: StatsRange; label: string }[];

const RANGE_IDS: readonly StatsRange[] = RANGES.map((r) => r.id);
// The per-agent table above the numbers is how a source is picked.
const SOURCE_IDS: readonly StatsSource[] = ["omp", "agy", "claude", "alibaba"];

const FOOT: Record<StatsSource, (ago: string) => string> = {
  omp: (ago) => `Data from omp stats, newest request ${ago}. Costs are estimates, not bills.`,
  agy: (ago) => `Decoded from agy conversation logs, newest request ${ago}. Token counts are approximate.`,
  alibaba: (ago) => `The part of omp's data served by the Alibaba Token Plan, newest request ${ago}. A flat monthly plan has no per-token price, so figures are tokens; the plan's credits are in the quota strip.`,
  claude: (ago) => `From Claude Code session logs, newest request ${ago}. Cost is each session's recorded total spread over its requests; output tokens are under-reported by the logs. Only sessions still on disk count.`,
};

const tokensOf = (r: StatsGroup): number => r.input + r.output + r.cacheRead + r.cacheWrite;
// omp reports estimated cost; agy is quota-based, so its figures are tokens.
type Metric = { value: (r: StatsGroup) => number; show: (n: number) => string; noun: string };
const COST: Metric = { value: (r) => r.cost, show: money, noun: "cost" };
const TOKENS: Metric = { value: tokensOf, show: compact, noun: "tokens" };

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="tile">
      <div className="tile-label">{label}</div>
      <div className="tile-value">{value}</div>
      {sub && <div className="tile-sub">{sub}</div>}
    </div>
  );
}

function Bars({ series, m }: { series: StatsReport["series"]; m: Metric }) {
  const of = (s: StatsReport["series"][number]): number => (m === COST ? s.cost : s.tokens);
  const max = Math.max(...series.map(of), 0.0001);
  return (
    <figure className="bars" aria-label={`${m.noun} over time`}>
      <div className="bars-plot">
        {series.map((s) => (
          <span key={s.label} className="bar" title={`${s.label}: ${m.show(of(s))}, ${s.requests} requests`} style={{ height: `${Math.max(3, (of(s) / max) * 100)}%` }} />
        ))}
      </div>
      <figcaption>
        <span>{series[0]?.label}</span>
        <span>peak {m.show(max)}</span>
        <span>{series[series.length - 1]?.label}</span>
      </figcaption>
    </figure>
  );
}

function Ranking({ title, rows, label, m, whole }: { title: string; rows: StatsGroup[]; label: (name: string) => string; m: Metric; whole: number }) {
  const max = Math.max(...rows.map(m.value), 0.0001);
  return (
    <section className="rank">
      <h2>{title}</h2>
      {rows.map((r) => (
        <div className="rank-row" key={r.name}>
          <div className="rank-head">
            <span className="rank-name">{label(r.name)}</span>
            <span className="rank-cost">{m.show(m.value(r))}{shareLabel(m.value(r), whole) && <small className="rank-sub"> {shareLabel(m.value(r), whole)}</small>}</span>
          </div>
          <span className="meter-track"><span className="meter-fill ok" style={{ width: `${Math.max(2, (m.value(r) / max) * 100)}%` }} /></span>
          <div className="rank-sub">{rankSub(r, m === COST)}</div>
        </div>
      ))}
    </section>
  );
}

export function Stats() {
  const [range, setRange] = useStoredChoice("stats-range", RANGE_IDS, "7d");
  const [source, setSource] = useStoredChoice("stats-source", SOURCE_IDS, "omp");
  const { data, error, loading } = usePoll<StatsReport>(`/api/stats?range=${range}&source=${source}`, 60000);
  const o = data?.overall;
  const shown = data?.range === range && data.source === source ? data : null;
  const [rangeOpen, setRangeOpen] = useState(false);
  const m = source === "agy" || source === "alibaba" ? TOKENS : COST;

  return (
    <>
      <div className="toolbar chips" role="group" aria-label="Time range">
        {/* Shut it is one chip naming the range; a tap lists them, and picking one shuts it. */}
        {rangeOpen ? (
          RANGES.map((r) => (
            <button key={r.id} data-track="Stats range" className="chip-btn" aria-pressed={range === r.id} onClick={() => { setRange(r.id); setRangeOpen(false); }}>{r.label}</button>
          ))
        ) : (
          <button className="chip-btn" data-track="Stats range" aria-expanded={false} aria-label={`Time range: ${RANGES.find((r) => r.id === range)?.label}. Tap to change`} onClick={() => setRangeOpen(true)}>{RANGES.find((r) => r.id === range)?.label} {"\u25be"}</button>
        )}
      </div>
      <AgentTotals range={range} selected={source} onSelect={setSource} />
      <RoutineSpend range={range} onSelect={(routine) => { saveRoutineFilter(routine); go("#/sessions"); }} />
      <QuotaStrip />
      <SystemStrip screen="stats" />
      {error && <div className="error">Could not load stats: {error}</div>}
      {loading && !shown && <div className="notice">Reading {source} stats…</div>}
      {shown && o && (
        <>
          <div className="tiles">
            <Tile label="Requests" value={compact(o.requests)} sub={o.errors > 0 ? `${compact(o.errors)} errors` : "no errors"} />
            {m === COST ? (
              <>
                <Tile label={source === "omp" ? "Est. cost" : "Cost"} value={money(o.cost)} sub={versusBefore(range, o.cost, shown.previous, "cost") ?? (source === "claude" ? "from Claude Code" : "API-equivalent")} />
                <Tile label="Tokens" value={compact(o.input + o.output + o.cacheRead + o.cacheWrite)} sub={`${compact(o.output)} output`} />
              </>
            ) : (
              <>
                <Tile label="Tokens" value={compact(o.input + o.output + o.cacheRead + o.cacheWrite)} sub={versusBefore(range, o.input + o.output + o.cacheRead + o.cacheWrite, shown.previous, "tokens") ?? "incl. cached"} />
                <Tile label="Output" value={compact(o.output)} sub="response + thinking" />
              </>
            )}
            <Tile label="Cache hit" value={`${(o.cacheRate * 100).toFixed(1)}%`} sub={o.tokensPerSecond ? `${Math.round(o.tokensPerSecond)} tok/s` : undefined} />
          </div>
          {shown.series.length > 1 && <Bars series={shown.series} m={m} />}
          <Ranking title="By model" rows={shown.byModel} label={(n) => n} m={m} whole={m.value({ name: "", ...o })} />
          <Ranking title="By project" rows={shown.byFolder} label={source === "omp" || source === "alibaba" ? folderLabel : (n) => n} m={m} whole={m.value({ name: "", ...o })} />
          {shown.asOf && <div className="stats-foot">{FOOT[source](agoLabel(shown.asOf))}</div>}
        </>
      )}
      <UsageCard />
    </>
  );
}
