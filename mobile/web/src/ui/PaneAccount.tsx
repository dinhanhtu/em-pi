import { useEffect, useRef, useState } from "react";
import { post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import { whenIdle } from "../idleRetry.ts";
import { contextLabel, contextPercent, contextTone, timeAgo } from "../logic.ts";
import type { PaneAccount as Account } from "../types.ts";
import { Meter } from "./QuotaStrip.tsx";

/**
 * Above a pane's transcript: which agent this is, the account it is signed in with (for omp, the one pinned to the
 * session) and what is left of that account's 5h and 7d quota, with when each resets. An omp that does not say which
 * account it uses shows each account it may be using instead.
 */
export function PaneAccount({ paneId }: { paneId: string }) {
  const url = `/api/panes/${encodeURIComponent(paneId)}/account`;
  const { data, reload } = usePoll<Account>(url, 30000);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | null>(null);
  const [compacting, setCompacting] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const stop = useRef(false);
  useEffect(() => () => void (stop.current = true), []);
  if (!data) return null;
  const compact = async () => {
    if (!window.confirm("Compact this agent's context? It summarises the conversation to free space, and is busy while it does.")) return;
    setCompacting(true);
    setAskError(null);
    try {
      await post(`/api/panes/${encodeURIComponent(paneId)}/compact`);
      reload();
    } catch (err) {
      setAskError((err as Error).message);
    } finally {
      setCompacting(false);
    }
  };
  const ask = async () => {
    if (waiting) {
      stop.current = true; // a second tap cancels the wait
      return;
    }
    stop.current = false;
    setAsking(true);
    setAskError(null);
    try {
      const end = await whenIdle(() => post(`/api/panes/${encodeURIComponent(paneId)}/detect-account`), { stopped: () => stop.current, onWaiting: () => setWaiting(true) });
      if (end === "done") reload();
      else if (end === "gave up") setAskError("omp stayed busy for 10 minutes: tap again when it is idle.");
    } catch (err) {
      setAskError((err as Error).message);
    } finally {
      setAsking(false);
      setWaiting(false);
    }
  };
  const who = [data.agent, data.provider && data.provider !== data.agent ? data.provider : null, data.account].filter(Boolean).join(" \u00b7 ");
  const shown = data.windows.length > 0 || !!data.candidates?.length;
  const ctx = data.context;
  const ctxPct = ctx ? contextPercent(ctx) : null;
  // Claude's window is unknown here, so it is offered by size: an agent past 200K tokens is slow and costly.
  const canCompact = !!ctx && (data.agent === "omp" || data.agent === "claude") && (ctxPct !== null ? ctxPct >= 50 : ctx.tokens >= 200000);
  const age = data.fetchedAt ? Date.now() - data.fetchedAt * 1000 : null;
  return (
    <section className="pane-account" aria-label="Agent account and remaining quota">
      <div className="pane-account-who">{who}</div>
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
      {canCompact && (
        <button className="pane-account-ask" disabled={compacting} onClick={() => void compact()} title="Types /compact in this pane. Only when the agent is idle.">
          {compacting ? "Compacting…" : "Compact context"}
        </button>
      )}
      {data.note && <div className="pane-account-note">{data.note}</div>}
      {data.canDetect && (
        <button className="pane-account-ask" disabled={asking && !waiting} onClick={() => void ask()} title="Types /session pin active in this pane: omp pins the account it is already using to this session and says which. It waits for the agent to be idle.">
          {waiting ? "Waiting for omp to finish… tap to cancel" : asking ? "Asking omp…" : "Ask omp which account"}
        </button>
      )}
      {askError && <div className="pane-account-note pane-account-error" role="alert">{askError}</div>}
      {data.detectedAt && <div className="pane-account-note">Asked omp {timeAgo(data.detectedAt)}: it pinned this account to the session.</div>}
      {age !== null && age > 300000 && shown && <div className="quota-stale">Quota numbers are {timeAgo(data.fetchedAt! * 1000)} old</div>}
    </section>
  );
}
