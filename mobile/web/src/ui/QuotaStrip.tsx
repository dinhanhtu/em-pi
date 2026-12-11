import { usePoll, useStoredFlag } from "../hooks.ts";
import { quotaSummary, quotaTone, resetLabel, timeAgo } from "../logic.ts";
import type { Quota, QuotaWindow } from "../types.ts";
import { ChevronIcon } from "./icons.tsx";

export function Meter({ w }: { w: QuotaWindow }) {
  const pct = Math.round(w.remaining);
  const shown = w.remaining < 10 ? w.remaining.toFixed(1) : String(pct);
  const reset = w.resetsAt ? ` · resets in ${resetLabel(w.resetsAt)}` : "";
  const name = w.label ?? w.key;
  return (
    <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${name} ${pct}% left${reset}`}>
      <span className="meter-key">{name}</span>
      <span className="meter-track"><span className={`meter-fill ${quotaTone(w.remaining)}`} style={{ width: `${Math.max(2, pct)}%` }} /></span>
      <span className="meter-pct">{shown}%</span>
      {w.resetsAt && <span className="meter-reset">resets in {resetLabel(w.resetsAt)}</span>}
    </div>
  );
}

/** Remaining 5h / 7d quota per provider, the same numbers the tmux status bar shows. Closed by default so the first agent sits above the fold on a phone; tap for the meters and every reset time. */
export function QuotaStrip() {
  const { data } = usePoll<Quota>("/api/quota", 30000);
  const [open, setOpen] = useStoredFlag("em-pi.quota.open", false);
  if (!data || data.providers.length === 0) return null;
  const rows = quotaSummary(data.providers);
  if (rows.length === 0) return null;
  const age = data.fetchedAt ? Date.now() - data.fetchedAt * 1000 : null;
  return (
    <section className="quota" aria-label="AI quota remaining">
      <button className="system-sum" aria-expanded={open} onClick={() => setOpen(!open)} title={open ? "Hide the quota bars" : "Show quota bars and reset times"}>
        <span className="system-line">
          <span className="system-who">Quota</span>{" "}
          {rows.map((p, i) => (
            <span key={p.id}>
              {i > 0 && " \u00b7 "}
              <span className="quota-sum-name">{p.label}</span>{" "}
              {p.windows.map((w, j) => (
                <span key={w.key}>
                  {j > 0 && " "}
                  <span className={w.tone === "ok" ? "" : w.tone}>{w.text}</span>
                </span>
              ))}
            </span>
          ))}
        </span>
        <ChevronIcon up={open} />
      </button>
      {open && (
        <div className="quota-body">
          {data.providers.filter((p) => p.windows.length > 0).map((p) => (
            <div className="quota-row" key={p.id}>
              <span className="quota-name">{p.label}</span>
              {p.windows.map((w) => <Meter key={w.key} w={w} />)}
            </div>
          ))}
        </div>
      )}
      {age !== null && age > 300000 && <div className="quota-stale">Quota cache is {timeAgo(data.fetchedAt! * 1000)} old</div>}
    </section>
  );
}
