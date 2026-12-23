import { usePoll, useStoredFlag } from "../hooks.ts";
import { accountSummary, COMPACTED_WARN, contextLabel, contextPercent, contextTone, shortModel, timeAgo } from "../logic.ts";
import type { PaneAccount as Account } from "../types.ts";
import { ChevronIcon } from "./icons.tsx";
import { Meter } from "./QuotaStrip.tsx";

/** " · 5h 97% · 7d 29%" left on an account, for its row in the picker. */
export function pinLeft(windows: { key: string; remaining: number }[]): string {
  const parts = windows.filter((w) => w.key !== "month").map((w) => `${w.key} ${Math.round(w.remaining)}%`);
  return parts.length ? ` · ${parts.join(" · ")}` : "";
}

/**
 * Above a pane's transcript: which agent this is, the account it is signed in with (for omp, the one pinned to the
 * session) and what is left of that account's 5h and 7d quota, with when each resets. An omp that does not say which
 * account it uses shows each account it may be using instead.
 */
export function PaneAccount({ paneId, inline = false }: { paneId: string; inline?: boolean }) {
  const url = `/api/panes/${encodeURIComponent(paneId)}/account`;
  const { data } = usePoll<Account>(url, 30000);
  const [open, setOpen] = useStoredFlag("pane-account-open", false); // closed: two lines, so the transcript gets the screen
  if (!data) return null;
  const sum = accountSummary(data);
  const shown = data.windows.length > 0 || !!data.candidates?.length;
  const ctx = data.context;
  // The model comes first on the quota line: which plan this run is spending on is the thing worth knowing at a glance.
  if (ctx?.model) sum.parts.unshift({ text: shortModel(ctx.model), tone: "ok" });
  const ctxPct = ctx ? contextPercent(ctx) : null;
  const age = data.fetchedAt ? Date.now() - data.fetchedAt * 1000 : null;
  const line = sum.parts.map((p, i) => <span key={p.text}>{i > 0 && " \u00b7 "}<span className={p.tone === "ok" ? "" : p.tone}>{p.text}</span></span>);
  return (
    <section className={inline ? "pane-account pane-account-inline" : "pane-account"} aria-label="Agent account and remaining quota">
      {!inline && <button className="pane-account-sum" aria-expanded={open} onClick={() => setOpen(!open)} title={open ? "Hide the account details" : "Show quota, context and account details"}>
        <span className="pane-account-text">
          <span className="pane-account-who">{sum.who}</span>
          <span className="pane-account-line">{line}</span>
        </span>
        <ChevronIcon up={open} />
      </button>}
      {(inline || open) && <div className="pane-account-body">
      {/* Inside the steward the summary row is the steward's own, so the account is named here. */}
      {inline && <div className="pane-account-line"><strong>{sum.who}</strong> {line}</div>}
      {data.windows.length > 0 && <div className="pane-account-meters">{data.windows.map((w) => <Meter key={w.key} w={w} />)}</div>}
      {data.candidates?.map((c) => (
        <div className="quota-row" key={c.label}>
          <span className="quota-name">{c.label}</span>
          {c.windows.map((w) => <Meter key={w.key} w={w} />)}
        </div>
      ))}
      {ctx && (
        <div className="meter" role={ctxPct === null ? undefined : "meter"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={ctxPct === null ? undefined : Math.round(ctxPct)} aria-label={`Context ${contextLabel(ctx)}`}>
          <span className="meter-key">context</span>
          {ctxPct === null ? <span className="meter-pct meter-text">{contextLabel(ctx)}</span> : (
            <>
              <span className="meter-track"><span className={`meter-fill ${contextTone(ctxPct)}`} style={{ width: `${Math.max(2, Math.round(ctxPct))}%` }} /></span>
              <span className="meter-pct meter-wide">{contextLabel(ctx)}</span>
            </>
          )}
        </div>
      )}
      {data.compactions && data.compactions.lastHour >= COMPACTED_WARN && (
        <div className="pane-account-note">Compacted {data.compactions.lastHour} times in the last hour: the context fills back up fast, so a fresh session may serve better.</div>
      )}
      {data.note && <div className="pane-account-note">{data.note}</div>}
      {age !== null && age > 300000 && shown && <div className="quota-stale">Quota numbers are {timeAgo(data.fetchedAt! * 1000)} old</div>}
      </div>}
    </section>
  );
}
