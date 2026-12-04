import { usePoll } from "../hooks.ts";
import { quotaTone, resetLabel, timeAgo } from "../logic.ts";
import type { Quota, QuotaWindow } from "../types.ts";

export function Meter({ w }: { w: QuotaWindow }) {
  const pct = Math.round(w.remaining);
  const shown = w.remaining < 10 ? w.remaining.toFixed(1) : String(pct);
  const reset = w.resetsAt ? ` · resets in ${resetLabel(w.resetsAt)}` : "";
  return (
    <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${w.key} ${pct}% left${reset}`}>
      <span className="meter-key">{w.key}</span>
      <span className="meter-track"><span className={`meter-fill ${quotaTone(w.remaining)}`} style={{ width: `${Math.max(2, pct)}%` }} /></span>
      <span className="meter-pct">{shown}%</span>
      {w.resetsAt && <span className="meter-reset">resets in {resetLabel(w.resetsAt)}</span>}
    </div>
  );
}

/** Remaining 5h / 7d quota per provider, the same numbers the tmux status bar shows. */
export function QuotaStrip() {
  const { data } = usePoll<Quota>("/api/quota", 30000);
  if (!data || data.providers.length === 0) return null;
  const age = data.fetchedAt ? Date.now() - data.fetchedAt * 1000 : null;
  return (
    <section className="quota" aria-label="AI quota remaining">
      {data.providers.map((p) => (
        <div className="quota-row" key={p.id}>
          <span className="quota-name">{p.label}</span>
          {p.windows.map((w) => <Meter key={w.key} w={w} />)}
        </div>
      ))}
      {age !== null && age > 300000 && <div className="quota-stale">Quota cache is {timeAgo(data.fetchedAt! * 1000)} old</div>}
    </section>
  );
}
