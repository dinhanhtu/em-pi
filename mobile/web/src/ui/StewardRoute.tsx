// The router chip and its proposal card on the paneless steward box: one tap asks the 135 M model
// where the typed message belongs, the card proposes, and only Confirm acts — through the send and
// open routes that already exist (ADR-002). While the host model server is down nothing here shows.

import { useEffect, useState } from "react";
import { get, post } from "../api.ts";
import { confirmBody, displayArgs, execRequest, reasonLine, refusalFor, showRoute, type Proposal } from "../routerLogic.ts";
import { paneHash } from "../router.ts";

export interface RouterStatus {
  up: boolean;
  lastError: string | null;
  p50Ms: number | null;
  lastAt: number;
  rows: number;
}

export function useRouterStatus(): [RouterStatus | null, (s: RouterStatus | null) => void] {
  const [status, setStatus] = useState<RouterStatus | null>(null);
  const refresh = () => void get<RouterStatus & { ok: boolean }>("/api/router/status").then((s) => setStatus(s)).catch(() => setStatus({ up: false, lastError: "unreachable", p50Ms: null, lastAt: 0, rows: 0 }));
  useEffect(refresh, []);
  return [status, setStatus];
}

/** The one-line health readout for the steward settings. */
export function RouterHealth() {
  const [status] = useRouterStatus();
  if (!status) return null;
  return (
    <p className="sub" role="status">
      {status.up ? `router up · p50 ${status.p50Ms ?? "—"} ms · ${status.rows} decisions collected` : `router down (${status.lastError ?? "not probed"})`}
    </p>
  );
}

/** Chip + card: Route appears while the router is up and no pane is chosen (the box is paneless by definition). */
export function StewardRoute({ question, disabled }: { question: string; disabled: boolean }) {
  const [status, setStatus] = useRouterStatus();
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [routed, setRouted] = useState("");
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);

  const route = async () => {
    setBusy(true);
    setOutcome(null);
    setProposal(null);
    setRouted(question.trim());
    try {
      const p = await post<Proposal & { ok: boolean }>("/api/router", { text: question.trim() });
      setProposal({ ...p });
      if (p.state === "off" && p.reason === "down") setStatus({ up: false, lastError: "down", p50Ms: null, lastAt: Date.now(), rows: 0 });
    } catch (e) {
      setOutcome((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (!proposal) return;
    setBusy(true);
    try {
      const live = await get<{ paneId: string }[]>("/api/panes");
      const refusal = refusalFor(proposal, (live ?? []).map((p) => p.paneId));
      if (refusal) {
        setOutcome(refusal); // the target vanished: nothing is typed anywhere, the row waits for its manual answer
        return;
      }
      const exec = execRequest(proposal, routed);
      if (!exec) {
        setOutcome(reasonLine(proposal));
        return;
      }
      await post("/api/router/confirm", confirmBody(proposal.id, proposal.decision, false));
      if (exec.kind === "doc") {
        await get(exec.url);
        if (exec.pane) location.hash = paneHash(exec.pane);
        setOutcome(`Opened ${exec.doc}.`);
      } else {
        if (exec.method === "GET") await get(exec.url);
        else await post(exec.url, exec.body);
        setOutcome(exec.kind === "send" ? "Sent." : exec.kind === "open" ? "Opening the project…" : "Called.");
      }
    } catch (e) {
      setOutcome((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const cancel = () => {
    void post("/api/router/confirm", confirmBody(proposal?.id ?? "", null, false)).catch(() => undefined);
    setProposal(null);
    setOutcome(null);
  };

  if (!proposal) return showRoute(status?.up ?? false, false) ? <RouteButton onClick={() => void route()} disabled={disabled || !question.trim() || busy} busy={busy} /> : null;
  if (proposal.state !== "proposed") return <p className="sub" role="status">{reasonLine(proposal)}</p>;
  const args = proposal.danger === "confirm" ? displayArgs(proposal) : [];
  return (
    <div className="desk-send" role="group" aria-label="Routing proposal">
      <strong>{proposal.label}</strong>
      {args.length > 0 && <span className="sub">{args.join("  ")}</span>}
      {proposal.decision?.do === "forward" && <span>{String(execRequest(proposal, routed)?.body?.text ?? routed)}</span>}
      {outcome ? <small className="bad" role="alert">{outcome}</small> : (
        <div className="actions">
          <button type="button" className="primary" data-track="Router confirm" disabled={busy} onClick={() => void confirm()}>{busy ? "Working…" : "Confirm"}</button>
          <button type="button" onClick={cancel}>Cancel</button>
        </div>
      )}
    </div>
  );
}

const RouteButton = ({ onClick, disabled, busy }: { onClick: () => void; disabled: boolean; busy: boolean }) => (
  <button type="button" disabled={disabled} onClick={onClick} title="Ask the local router where this message belongs">{busy ? "Routing…" : "Route"}</button>
);
