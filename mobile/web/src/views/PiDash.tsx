import { useCallback, useEffect, useRef, useState } from "react";
import { go } from "../router.ts";
import { panelHealthAnswer, piPanelNote } from "../logic.ts";
import { BackIcon } from "../ui/icons.tsx";

/** How often the panel asks: while it is down, so it appears by itself once the Pi boots or the network heals;
 * while it is up, a liveness ask that catches the Pi dying mid-visit. */
const PROBE_MS = 5000;

/** The liveness ask of a mounted frame. The Pi's dashboard may answer `/health` with a word; the one in the field
 * today answers 404, which falls the heartbeat back to the page check. */
async function askHealth(): Promise<"ok" | "ask" | "none"> {
  try {
    const res = await fetch("/pi/health", { cache: "no-store" });
    return panelHealthAnswer(res.status);
  } catch {
    return panelHealthAnswer(null); // the dashboard itself did not answer
  }
}

/** The Raspberry Pi's own dashboard — player, library, browse, Bluetooth, Wi-Fi, system — proxied by this app under
 * `/pi/` rather than framed at the Pi's own address. The phone then needs nothing but em-pi: the Pi's own name is
 * tailnet-only, so a phone without Tailscale cannot reach it, and a cross-origin frame gives the page no way to say
 * why. Behind the proxy the panel is one same-origin page, and its data is whatever the Pi is serving right now.
 *
 * While the Pi is unreachable the proxy answers a JSON 502, which the frame would render as raw text and recover
 * from nothing on its own: so a small page ask comes first, a down panel shows its reason with a Retry, and the ask
 * repeats while the page is open. The frame is only mounted while the panel answers with a page.
 *
 * While the frame is open the same few seconds keep a heartbeat on the Pi, so a Pi that dies mid-visit is caught the
 * same way: a refused liveness ask is confirmed with the page check — a blip keeps the frame, a real death shows the
 * notice and self-heals once the Pi answers again. A Pi that answers no `/health` falls back to the page check as
 * the heartbeat. */
export function PiDash() {
  // Remounting the iframe is the reload: the Pi's page re-reads its state from the top.
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState<string | null | undefined>(undefined); // undefined: the first check has not answered yet
  const alive = useRef(true);
  const healthless = useRef(false); // a Pi that answers no /health: the page check alone keeps the beat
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
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (note === null && !healthless.current) {
        // The frame is up: a refused liveness ask never takes it on its own — the page check says why, so a
        // blip keeps the frame and a real death replaces it with the notice.
        void askHealth().then((state) => {
          if (!alive.current) return;
          if (state === "none") healthless.current = true; // this Pi has no /health: the page check is the heartbeat now
          if (state !== "ok") void probe();
        });
        return;
      }
      void probe(); // down (or not yet checked): re-ask the page so the panel returns on its own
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