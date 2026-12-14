import { useEffect, useState } from "react";
import { get } from "../api.ts";
import { fromLocalInput, toLocalInput } from "../time.ts";
import type { Hit } from "../types.ts";

interface Span {
  first: string;
  last: string;
}

const stamp = (ts: string) => new Date(ts).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
const PRESETS: [label: string, ago: number | null][] = [["Start", null], ["An hour ago", 3600e3], ["A day ago", 86400e3]];

/** Open the session at a moment: a date and time, or one of a few shortcuts. The server finds the first message at or after it. */
export function JumpTime({ id, open, onPick }: { id: string; open: boolean; onPick: (spot: Pick<Hit, "id" | "at">) => void }) {
  const [span, setSpan] = useState<Span | null>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || span) return;
    get<Span>(`/api/sessions/${id}?span=1`).then((s) => {
      setSpan(s);
      setValue((v) => v || toLocalInput(Date.parse(s.last)));
    }, () => {});
  }, [open, span, id]);

  const jump = async (time: number | null) => {
    if (time === null) return setError("Pick a date and time.");
    setBusy(true);
    setError(null);
    try {
      onPick(await get<Pick<Hit, "id" | "at">>(`/api/sessions/${id}?time=${Math.max(0, Math.round(time))}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not jump.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="jump-time">
      <div className="find-bar">
        <input
          type="datetime-local"
          value={value}
          min={span ? toLocalInput(Date.parse(span.first)) : undefined}
          max={span ? toLocalInput(Date.parse(span.last)) : undefined}
          aria-label="Jump to a date and time"
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && void jump(fromLocalInput(value))}
        />
        <button className="jump-go" aria-label="Jump to that time" onClick={() => void jump(fromLocalInput(value))} disabled={busy}>Go</button>
      </div>
      <div className="jump-presets">
        {PRESETS.map(([label, ago]) => (
          <button key={label} className="chip-btn" disabled={busy} onClick={() => void jump(ago === null ? 0 : (span ? Date.parse(span.last) : Date.now()) - ago)}>{label}</button>
        ))}
        {span && <span className="sub">{stamp(span.first)} to {stamp(span.last)}</span>}
      </div>
      {error && <div className="error" role="alert">{error}</div>}
    </div>
  );
}
