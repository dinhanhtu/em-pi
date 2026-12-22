import { useState } from "react";
import { usePoll } from "../hooks.ts";
import { agoLabel, compact } from "../logic.ts";

interface Kind { agent: string; kind: string; count: number; freedPct: number; noGain: number; medianGapMin: number | null; freed: number }
interface Recent { ts: number; agent: string; kind: string; project: string; before: number; after: number; gapMin: number | null }
interface Report { summary: { days: number; total: number; kinds: Kind[]; recent: Recent[] } }

const gap = (min: number): string => (min >= 120 ? `${Math.round(min / 60)} h` : `${Math.round(min)} min`);

function kindSub(k: Kind): string {
  const parts = [`${k.count} compaction${k.count === 1 ? "" : "s"}, ${compact(k.freed)} tokens freed`];
  if (k.medianGapMin !== null) parts.push(`the next one came ${gap(k.medianGapMin)} later (median)`);
  if (k.noGain > 0) parts.push(`${k.noGain} freed nothing`);
  return parts.join(" · ");
}

/** Whether compacting a conversation buys room, and for how long, from the agents' own session logs, so the trigger point can be judged on numbers. */
export function CompactionCard() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="toolbar chips">
        <button className="chip-btn" data-track="Compaction log" aria-expanded={open} onClick={() => setOpen(!open)}>Compaction {open ? "\u25b4" : "\u25be"}</button>
      </div>
      {open && <CompactionReport />}
    </>
  );
}

function CompactionReport() {
  const { data, error, loading } = usePoll<Report>("/api/compactions?days=30", 0);
  const s = data?.summary;
  return (
    <>
      {error && <div className="error">Could not load compactions: {error}</div>}
      {loading && !s && <div className="notice">Reading session logs…</div>}
      {s && s.total === 0 && <div className="notice">No compactions in the last {s.days} days.</div>}
      {s && s.total > 0 && (
        <>
          <section className="rank">
            <h2>Freed per compaction, last {s.days} days</h2>
            {s.kinds.map((k) => (
              <div className="rank-row" key={`${k.agent}:${k.kind}`}>
                <div className="rank-head">
                  <span className="rank-name">{k.agent} · {k.kind}</span>
                  <span className="rank-cost">{k.freedPct}%</span>
                </div>
                <div className="rank-sub">{kindSub(k)}</div>
              </div>
            ))}
          </section>
          <section className="rank">
            <h2>Latest</h2>
            {s.recent.map((r) => (
              <div className="rank-row" key={`${r.agent}:${r.ts}:${r.project}`}>
                <div className="rank-head">
                  <span className="rank-name">{r.project}</span>
                  <span className="rank-cost">{compact(r.before)} → {compact(r.after)}</span>
                </div>
                <div className="rank-sub">{r.agent} · {r.kind} · {agoLabel(r.ts)}{r.gapMin === null ? "" : ` · ${gap(r.gapMin)} after the one before`}</div>
              </div>
            ))}
          </section>
          <div className="stats-foot">omp and Claude Code write each compaction into the session. agy shows only its fill, so a drop of 10+ points that does not reach 0 is counted as one (inferred).</div>
        </>
      )}
    </>
  );
}
