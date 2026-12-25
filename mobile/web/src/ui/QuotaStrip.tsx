import { useStoredFlag } from "../hooks.ts";
import { quotaTone, quotaWorst, resetLabel, timeAgo } from "../logic.ts";
import type { QuotaWindow } from "../types.ts";
import { ChevronIcon } from "./icons.tsx";
import { useQuota } from "./useQuota.ts";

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

/** The Stats detail behind the bottom QuotaBar: a summary line that opens to every meter and reset time. Stats exists to read the quota, so it starts open. */
export function QuotaStrip() {
  const { data } = useQuota();
  const [open, setOpen] = useStoredFlag("em-pi.quota.open.stats", true);
  if (!data || data.providers.length === 0) return null;
  const rows = quotaWorst(data.providers);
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
              <span className={p.tone === "ok" ? "" : p.tone}>{p.text}</span>
            </span>

          ))}
        </span>
        <ChevronIcon up={open} />
      </button>
      {open && (
        <div className="quota-body">
          {data.providers.filter((p) => p.windows.length > 0).map((p) => (
            <div className="quota-row" key={p.id}>
              <span className="quota-name">
                {p.label}
                {p.staleAt !== undefined && <span className="quota-old" title="omp cannot read this plan now; these are the last numbers it saw">stale · read {timeAgo(p.staleAt * 1000)} ago</span>}
              </span>
              {p.windows.map((w) => <Meter key={w.key} w={w} />)}
            </div>
          ))}
        </div>
      )}
      {age !== null && age > 300000 && <div className="quota-stale">Quota cache is {timeAgo(data.fetchedAt! * 1000)} old</div>}
    </section>
  );
}
