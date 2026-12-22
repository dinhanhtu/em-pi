import { useState } from "react";
import { barDetail } from "../statsCompare.ts";
import type { StatsReport } from "../types.ts";
import "./statsBars.css";

type Point = StatsReport["series"][number];

/** The spend over time as bars. A hover title never shows on a phone, so a tap on a bar names its bucket in the caption. */
export function StatsBars({ series, value, show, noun }: { series: Point[]; value: (p: Point) => number; show: (n: number) => string; noun: string }) {
  // Kept by label, not position: a new range brings other buckets, and a label that is gone simply selects nothing.
  const [picked, setPicked] = useState<string | null>(null);
  const max = Math.max(...series.map(value), 0.0001);
  const on = series.find((s) => s.label === picked);
  return (
    <figure className="bars" aria-label={`${noun} over time`}>
      <div className="bars-plot">
        {series.map((s) => (
          <button
            key={s.label}
            type="button"
            className="bar-hit"
            data-track="Stats bar"
            aria-pressed={s === on}
            aria-label={barDetail(s.label, show(value(s)), s.requests)}
            onClick={() => setPicked(s === on ? null : s.label)}
          >
            <span className="bar" style={{ height: `${Math.max(3, (value(s) / max) * 100)}%` }} />
          </button>
        ))}
      </div>
      <figcaption>
        <span>{series[0]?.label}</span>
        <span className="bars-pick" aria-live="polite">{on ? barDetail(on.label, show(value(on)), on.requests) : `peak ${show(max)}`}</span>
        <span>{series[series.length - 1]?.label}</span>
      </figcaption>
    </figure>
  );
}
