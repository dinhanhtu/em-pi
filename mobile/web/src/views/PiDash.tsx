import { useCallback, useEffect, useRef, useState } from "react";
import { go } from "../router.ts";
import { piPanelNote } from "../logic.ts";
import { BackIcon } from "../ui/icons.tsx";

/** How often a panel that is down asks again, so it appears by itself once the Pi boots or the network heals. */
const PROBE_MS = 5000;

/** The Raspberry Pi's own dashboard — player, library, browse, Bluetooth, Wi-Fi, system — proxied by this app under
 * `/pi/` rather than framed at the Pi's own address. The phone then needs nothing but em-pi: the Pi's own name is
 * tailnet-only, so a phone without Tailscale cannot reach it, and a cross-origin frame gives the page no way to say
 * why. Behind the proxy the panel is one same-origin page, and its data is whatever the Pi is serving right now.
 *
 * While the Pi is unreachable the proxy answers a JSON 502, which the frame would render as raw text and recover
 * from nothing on its own: so a small page ask comes first, a down panel shows its reason with a Retry, and the ask
 * repeats while the page is open. The frame is only mounted while the panel answers with a page. */
export function PiDash() {
  // Remounting the iframe is the reload: the Pi's page re-reads its state from the top.
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState<string | null | undefined>(undefined); // undefined: the first check has not answered yet
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const probe = useCallback(async () => {
    let status: number | null = null;
    let message: string | null = null;
    try {
      const res = await fetch("/pi/", { cache: "no-store" });
      status = res.status;
      if (!res.ok) message = ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? null;
    } catch {
      status = null; // the dashboard itself did not answer
    }
    if (alive.current) setNote(piPanelNote(status, message));
  }, []);
  useEffect(() => { void probe(); }, [probe, attempt]);
  useEffect(() => {
    if (note === null || note === undefined) return; // the frame is up: its own polls are the heartbeat
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void probe();
    }, PROBE_MS);
    return () => clearInterval(t);
  }, [note, probe]);
  return (
    <div className="pane">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to panes" data-track="Back to panes" onClick={() => go("#/panes")}><BackIcon /></button>
        <h1>Pi<small>player, library, Wi-Fi</small></h1>
        <button data-track="Reload the Pi panel" onClick={() => setAttempt((n) => n + 1)}>Reload</button>
      </header>
      {note ? (
        <div className="notice" role="alert">
          {note}
          <div className="actions" style={{ justifyContent: "center" }}>
            <button className="primary" style={{ minHeight: 44 }} data-track="Retry the Pi panel" onClick={() => setAttempt((n) => n + 1)}>Retry</button>
          </div>
        </div>
      ) : note === undefined ? (
        <div className="notice">Checking the Pi panel…</div>
      ) : (
        <div className="pi-frame-wrap">
          <iframe key={attempt} className="pc-frame" src="/pi/" title="Raspberry Pi dashboard" />
        </div>
      )}
    </div>
  );
}