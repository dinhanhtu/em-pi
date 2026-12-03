import { useState } from "react";
import { usePoll } from "../hooks.ts";
import { agoLabel, compact, folderLabel, money } from "../logic.ts";
import type { StatsGroup, StatsRange, StatsReport } from "../types.ts";
import { QuotaStrip } from "../ui/QuotaStrip.tsx";

const RANGES: { id: StatsRange; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7 days" },
  { id: "30d", label: "30 days" },
  { id: "all", label: "All" },
];

function Tile({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="tile">
      <div className="tile-label">{label}</div>
      <div className="tile-value">{value}</div>
      {sub && <div className="tile-sub">{sub}</div>}
    </div>
  );
}

function Bars({ series }: { series: StatsReport["series"] }) {
  const max = Math.max(...series.map((s) => s.cost), 0.0001);
  return (
    <figure className="bars" aria-label="Estimated cost over time">
      <div className="bars-plot">
        {series.map((s) => (
          <span key={s.label} className="bar" title={`${s.label}: ${money(s.cost)}, ${s.requests} requests`} style={{ height: `${Math.max(3, (s.cost / max) * 100)}%` }} />
        ))}
      </div>
      <figcaption>
        <span>{series[0]?.label}</span>
        <span>peak {money(max)}</span>
        <span>{series[series.length - 1]?.label}</span>
      </figcaption>
    </figure>
  );
}

function Ranking({ title, rows, label }: { title: string; rows: StatsGroup[]; label: (name: string) => string }) {
  const max = Math.max(...rows.map((r) => r.cost), 0.0001);
  return (
    <section className="rank">
      <h2>{title}</h2>
      {rows.map((r) => (
        <div className="rank-row" key={r.name}>
          <div className="rank-head">
            <span className="rank-name">{label(r.name)}</span>
            <span className="rank-cost">{money(r.cost)}</span>
          </div>
          <span className="meter-track"><span className="meter-fill ok" style={{ width: `${Math.max(2, (r.cost / max) * 100)}%` }} /></span>
          <div className="rank-sub">{compact(r.requests)} requests · {compact(r.input + r.output + r.cacheRead + r.cacheWrite)} tokens</div>
        </div>
      ))}
    </section>
  );
}

export function Stats() {
  const [range, setRange] = useState<StatsRange>("7d");
  const { data, error, loading } = usePoll<StatsReport>(`/api/stats?range=${range}`, 60000);
  const o = data?.overall;
  const shown = data?.range === range ? data : null;

  return (
    <>
      <QuotaStrip />
      <div className="toolbar chips" role="group" aria-label="Time range">
        {RANGES.map((r) => (
          <button key={r.id} className="chip-btn" aria-pressed={range === r.id} onClick={() => setRange(r.id)}>{r.label}</button>
        ))}
      </div>
      {error && <div className="error">Could not load stats: {error}</div>}
      {loading && !shown && <div className="notice">Reading omp stats…</div>}
      {shown && o && (
        <>
          <div className="tiles">
            <Tile label="Requests" value={compact(o.requests)} sub={o.errors > 0 ? `${compact(o.errors)} errors` : "no errors"} />
            <Tile label="Est. cost" value={money(o.cost)} sub="API-equivalent" />
            <Tile label="Tokens" value={compact(o.input + o.output + o.cacheRead + o.cacheWrite)} sub={`${compact(o.output)} output`} />
            <Tile label="Cache hit" value={`${(o.cacheRate * 100).toFixed(1)}%`} sub={o.tokensPerSecond ? `${Math.round(o.tokensPerSecond)} tok/s` : undefined} />
          </div>
          {shown.series.length > 1 && <Bars series={shown.series} />}
          <Ranking title="By model" rows={shown.byModel} label={(n) => n} />
          <Ranking title="By project" rows={shown.byFolder} label={folderLabel} />
          {shown.asOf && <div className="stats-foot">Data from omp stats, newest request {agoLabel(shown.asOf)}. Costs are estimates, not bills.</div>}
        </>
      )}
    </>
  );
}
