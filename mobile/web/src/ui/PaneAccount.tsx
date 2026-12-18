import { useEffect, useRef, useState } from "react";
import { post } from "../api.ts";
import { usePoll, useStoredFlag } from "../hooks.ts";
import { whenIdle } from "../idleRetry.ts";
import { accountSummary, contextLabel, contextPercent, contextTone, shortModel, timeAgo, UNKNOWN_WINDOW_WARN } from "../logic.ts";
import type { PaneAccount as Account } from "../types.ts";
import { useAsk } from "./AskBox.tsx";
import { ChevronIcon } from "./icons.tsx";
import { ModelField } from "./ModelField.tsx";
import { Meter } from "./QuotaStrip.tsx";

/** The commands this box types into the pane: one at a time, each waiting for the agent to be idle. */
type Command = "model" | "compact" | "ask" | "pin";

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
  const { data, reload } = usePoll<Account>(url, 30000);
  const [askError, setAskError] = useState<string | null>(null);
  const [modelOpen, setModelOpen] = useState(false);
  const [wanted, setWanted] = useState("");
  const [pinWanted, setPinWanted] = useState("");
  // Which command is on its way, and whether it is still posting or already waiting for the agent to be idle.
  const [pending, setPending] = useState<{ kind: Command; waiting: boolean } | null>(null);
  const [open, setOpen] = useStoredFlag("pane-account-open", false); // closed: two lines, so the transcript gets the screen
  const { ask, node } = useAsk();
  const stop = useRef(false);
  useEffect(() => () => void (stop.current = true), []);
  if (!data) return null;
  /** Types one command into the pane, waiting out a busy agent (a retry every 4 s for up to 10 minutes); a second tap on its button cancels the wait. */
  const typed = async (kind: Command, command: () => Promise<unknown>, done: () => void, gaveUp: string) => {
    if (pending) {
      if (pending.kind === kind && pending.waiting) stop.current = true; // a second tap cancels the wait
      return; // one typed command at a time
    }
    stop.current = false;
    setPending({ kind, waiting: false });
    setAskError(null);
    try {
      const end = await whenIdle(command, { stopped: () => stop.current, onWaiting: () => setPending({ kind, waiting: true }) });
      if (end === "done") done();
      else if (end === "gave up") setAskError(gaveUp);
    } catch (err) {
      setAskError((err as Error).message);
    } finally {
      setPending(null);
    }
  };
  /** A button takes no tap while another command is on its way, or while its own post is; while it waits for the agent, a tap cancels. */
  const held = (kind: Command) => pending !== null && !(pending.kind === kind && pending.waiting);
  const compact = async () => {
    if (!(await ask("Compact this agent's context? It summarises the conversation to free space, and is busy while it does.", "compact this agent's context"))) return;
    void typed("compact", () => post(`/api/panes/${encodeURIComponent(paneId)}/compact`), reload, "The agent stayed busy for 10 minutes: tap Compact context again when it is idle.");
  };
  const changeModel = () =>
    void typed(
      "model",
      () => post(`/api/panes/${encodeURIComponent(paneId)}/model`, { model: wanted.trim() }),
      () => {
        setModelOpen(false);
        // The account's provider moves at once (omp's log), but the model name is read from the log at most every 10 s.
        setTimeout(reload, 2000);
        setTimeout(reload, 12000);
      },
      "The agent stayed busy for 10 minutes: tap Change model again when it is idle.",
    );
  const pin = () =>
    void typed(
      "pin",
      () => post(`/api/panes/${encodeURIComponent(paneId)}/pin-account`, { account: pinWanted }),
      () => {
        // omp publishes its account on a 10 s poll.
        setTimeout(reload, 2000);
        setTimeout(reload, 12000);
      },
      "The agent stayed busy for 10 minutes: tap Use this account again when it is idle.",
    );
  const detect = () => void typed("ask", () => post(`/api/panes/${encodeURIComponent(paneId)}/detect-account`), reload, "omp stayed busy for 10 minutes: tap again when it is idle.");
  const sum = accountSummary(data);
  const shown = data.windows.length > 0 || !!data.candidates?.length;
  const ctx = data.context;
  // The model comes first on the quota line: which plan this run is spending on is the thing worth knowing at a glance.
  if (ctx?.model) sum.parts.unshift({ text: shortModel(ctx.model), tone: "ok" });
  const ctxPct = ctx ? contextPercent(ctx) : null;
  // Claude's window is unknown here, so it is offered by size: an agent past 200K tokens is slow and costly.
  const canCompact = !!ctx && (data.agent === "omp" || data.agent === "claude") && (ctxPct !== null ? ctxPct >= 50 : ctx.tokens >= UNKNOWN_WINDOW_WARN);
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
      {data.pinChoices && (
        <div className="pane-model">
          <label>Claude account for this pane
            <select aria-label="Claude account for this pane" value={pinWanted} disabled={pending !== null} onChange={(e) => setPinWanted(e.target.value)}>
              <option value="">choose an account</option>
              {data.pinChoices.map((c) => <option key={c.value} value={c.value}>{c.label}{pinLeft(c.windows)}</option>)}
            </select>
          </label>
          <button className="pane-account-ask" data-track="Use this account" disabled={held("pin") || !pinWanted} onClick={() => pin()} title="Types /session pin <account> in this pane when the agent is idle. Pick the model first: the pin is for the provider of the model in use.">
            {pending?.kind === "pin" ? (pending.waiting ? "Waiting for the agent… tap to cancel" : "Pinning…") : "Use this account"}
          </button>
        </div>
      )}
      {(data.agent === "omp" || data.agent === "claude") && (modelOpen ? (
        <div className="pane-model">
          <ModelField label="Model for this pane" placeholder="its model now" value={wanted} onChange={setWanted} disabled={pending !== null} hint="Typed as /model <name>: omp takes a listed name, claude takes sonnet, opus or haiku." />
          <div className="actions">
            <button className="primary" data-track="Change model" disabled={held("model") || !wanted.trim()} onClick={() => changeModel()}>
              {pending?.kind === "model" ? (pending.waiting ? "Waiting for the agent… tap to cancel" : "Changing…") : "Change model"}
            </button>
            <button onClick={() => { if (pending?.kind === "model") stop.current = true; setModelOpen(false); }}>Cancel</button>
          </div>
        </div>
      ) : (
        <button className="pane-account-ask" data-track="Open the model box" onClick={() => { setWanted(ctx?.model ?? ""); setModelOpen(true); }} title="Types /model <name> in this pane when the agent is idle: it waits for the run to end.">
          {ctx?.model ? `Model: ${shortModel(ctx.model)}` : "Change model"}
        </button>
      ))}
      {canCompact && (
        <button className="pane-account-ask" data-track="Compact context" disabled={held("compact")} onClick={() => compact()} title="Types /compact in this pane when the agent is idle: it waits for the run to end.">
          {pending?.kind === "compact" ? (pending.waiting ? "Waiting for the agent… tap to cancel" : "Compacting…") : "Compact context"}
        </button>
      )}
      {data.note && <div className="pane-account-note">{data.note}</div>}
      {data.canDetect && (
        <button className="pane-account-ask" data-track="Ask omp which account" disabled={held("ask")} onClick={() => detect()} title="Types /session pin active in this pane: omp pins the account it is already using to this session and says which. It waits for the agent to be idle.">
          {pending?.kind === "ask" ? (pending.waiting ? "Waiting for omp to finish… tap to cancel" : "Asking omp…") : data.detectedAt ? "Ask again" : "Ask omp which account"}
        </button>
      )}
      {askError && <div className="pane-account-note pane-account-error" role="alert">{askError}</div>}
      {data.detectedAt && <div className="pane-account-note">Asked omp {timeAgo(data.detectedAt)}: it pinned this account to the session.</div>}
      {age !== null && age > 300000 && shown && <div className="quota-stale">Quota numbers are {timeAgo(data.fetchedAt! * 1000)} old</div>}
      </div>}
      {node}
    </section>
  );
}
