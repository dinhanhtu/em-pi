import { useState } from "react";
import { post } from "../api.ts";
import { usePoll } from "../hooks.ts";
import { paneTitle } from "../logic.ts";
import type { GateItem, Pane } from "../types.ts";

const MAX_SEND = 4000;

/** Sort live agent panes so names/projects mentioned in the gate float to the top. */
function rankPanes(panes: Pane[], gate: GateItem): Pane[] {
  const hay = `${gate.title} ${gate.body ?? ""} ${gate.routine}`.toLowerCase();
  const score = (p: Pane) => {
    const label = `${paneTitle(p)} ${p.cwd}`.toLowerCase();
    const parts = label.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);
    return parts.some((w) => hay.includes(w)) ? 1 : 0;
  };
  return panes
    .filter((p) => p.agent !== null)
    .sort((a, b) => score(b) - score(a) || paneTitle(a).localeCompare(paneTitle(b)));
}

/** Forward a routine gate's title and body straight to a live agent pane. */
export function GateSend({ gate }: { gate: GateItem }) {
  const [open, setOpen] = useState(false);
  const [sending, setSending] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const list = usePoll<Pane[]>(open ? "/api/panes" : null, 10_000);
  const panes = Array.isArray(list.data) ? rankPanes(list.data, gate) : [];

  const sendTo = async (p: Pane) => {
    const text = [gate.title, gate.body].filter(Boolean).join("\n\n").slice(0, MAX_SEND);
    const label = paneTitle(p);
    setSending(p.paneId);
    setError(null);
    setSent(null);
    try {
      await post(`/api/panes/${encodeURIComponent(p.paneId)}/reply`, { text });
      setSent(`Sent to @${label}.`);
      setOpen(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSending(null);
    }
  };

  return (
    <div className="gate-send" style={{ marginTop: 8 }}>
      <div className="actions" style={{ marginTop: 0 }}>
        <button type="button" data-track="Send gate to pane" aria-expanded={open} onClick={() => { setOpen(!open); setError(null); }}>
          {open ? "Cancel" : "Send to pane"}
        </button>
        {sent && <span className="sub" role="status">{sent}</span>}
      </div>
      {open && (
        <div className="actions" role="group" aria-label="Choose a pane" style={{ marginTop: 6 }}>
          {list.data && panes.length === 0 && <span className="sub">No agent panes running.</span>}
          {!list.data && !list.error && <span className="sub">Loading panes…</span>}
          {panes.map((p) => (
            <button key={p.paneId} type="button" disabled={sending !== null} onClick={() => void sendTo(p)}>
              {sending === p.paneId ? "Sending…" : `@${paneTitle(p)}`}
            </button>
          ))}
        </div>
      )}
      {(error || list.error) && <div className="error" role="alert" style={{ marginTop: 6 }}>{error ?? list.error}</div>}
    </div>
  );
}
