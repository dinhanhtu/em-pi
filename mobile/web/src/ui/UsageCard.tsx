import { useState } from "react";
import { usePoll } from "../hooks.ts";
import { agoLabel } from "../logic.ts";
import { usageRowSub } from "../usageLogic.ts";
import { setUsageOn, usageOn } from "../usage.ts";

interface Ranked { label: string; count: number; last: number; seconds?: number; quick?: number; bounced?: number }
interface Report {
  enabled: boolean;
  summary: { days: number; events: number; since: number | null; views: Ranked[]; taps: Ranked[]; rage: Ranked[]; errors: Ranked[]; apifail: Ranked[] };
}

const mins = (s: number): string => (s >= 90 ? `${Math.round(s / 60)} min` : `${s} s`);

function Rows({ title, rows, unit }: { title: string; rows: Ranked[]; unit: string }) {
  if (rows.length === 0) return null;
  return (
    <section className="rank">
      <h2>{title}</h2>
      {rows.map((r) => (
        <div className="rank-row" key={r.label}>
          <div className="rank-head">
            <span className="rank-name">{r.label}</span>
            <span className="rank-cost">{r.count}×</span>
          </div>
          <div className="rank-sub">{usageRowSub(r, unit, mins)}</div>
        </div>
      ))}
    </section>
  );
}

/** How this dashboard is used, from its own log, so what to improve next is a count and not a guess. */
export function UsageCard() {
  const [open, setOpen] = useState(false);
  // The report is read only once it is opened.
  return (
    <>
      <div className="toolbar chips">
        <button className="chip-btn" data-track="App usage" aria-expanded={open} onClick={() => setOpen(!open)}>App usage {open ? "\u25b4" : "\u25be"}</button>
      </div>
      {open && <UsageReport />}
    </>
  );
}

function UsageReport() {
  const { data } = usePoll<Report>("/api/usage?days=7", 0);
  const [on, setOn] = useState(usageOn());
  const s = data?.summary;
  return (
    <>
      <section className="card">
        <label className="snip-opt" data-track="Usage log option">
          <input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); setUsageOn(e.target.checked); }} />
          Record which screens and buttons I use, on this device only, to improve the app. No typed text or agent output is kept.
        </label>
        {data && !data.enabled && <div className="notice">The server has recording off (EM_PI_USAGE=0).</div>}
        {s && s.events > 0 && <div className="stats-foot">Last {s.days} days: {s.events} events, the oldest {s.since ? agoLabel(s.since) : "now"}.</div>}
      </section>
      {s && (
        <>
          <Rows title="Screens opened" rows={s.views} unit="open" />
          <Rows title="Buttons tapped" rows={s.taps} unit="" />
          <Rows title="Taps that seemed to do nothing" rows={s.rage} unit="" />
          <Rows title="Errors" rows={s.errors} unit="" />
          <Rows title="Requests that failed" rows={s.apifail} unit="" />
        </>
      )}
    </>
  );
}
