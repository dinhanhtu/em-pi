import { useRef, useState, type PointerEvent } from "react";
import { barAt, barDetail, peakLabel } from "../statsCompare.ts";
import type { StatsReport } from "../types.ts";
import "./statsBars.css";

type Point = StatsReport["series"][number];

/** The spend over time as bars. A hover title never shows on a phone, so a tap on a bar names its bucket in the caption. */
export function StatsBars({ series, value, show, noun }: { series: Point[]; value: (p: Point) => number; show: (n: number) => string; noun: string }) {
  // Kept by label, not position: a new range brings other buckets, and a label that is gone simply selects nothing.
  const [picked, setPicked] = useState<string | null>(null);
  // A drag from one bar to another has chosen its bar already; the click that ends it must not toggle that choice off again.
  const dragFrom = useRef<number | null>(null);
  const dragged = useRef(false);
  const under = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return barAt(e.clientX, r.left, r.width, series.length);
  };
  const max = Math.max(...series.map(value), 0.0001);
  const on = series.find((s) => s.label === picked);
  return (
    <figure className="bars" aria-label={`${noun} over time`}>
      <div
        className="bars-plot"
        onPointerDown={(e) => { dragFrom.current = under(e); dragged.current = false; }}
        onPointerMove={(e) => {
          if (e.buttons === 0 || dragFrom.current === null) return;
          const at = under(e);
          if (at === null) return;
          if (at !== dragFrom.current) dragged.current = true;
          if (dragged.current) setPicked(series[at]?.label ?? null);
        }}
      >
        {series.map((s) => (
          <button
            key={s.label}
            type="button"
            className="bar-hit"
            data-track="Stats bar"
            aria-pressed={s === on}
            aria-label={barDetail(s.label, show(value(s)), s.requests)}
            onClick={() => (dragged.current ? (dragged.current = false) : setPicked(s === on ? null : s.label))}
          >
            <span className="bar" style={{ height: `${Math.max(3, (value(s) / max) * 100)}%` }} />
          </button>
        ))}
      </div>
      <figcaption>
        <span>{series[0]?.label}</span>
        <span className="bars-pick" aria-live="polite">{on ? barDetail(on.label, show(value(on)), on.requests) : peakLabel(series, value, show)}</span>
        <span>{series[series.length - 1]?.label}</span>
      </figcaption>
    </figure>
  );
}
