import { useCallback, useEffect, useRef, useState } from "react";
import { go } from "../router.ts";
import { pcPanelNote } from "../logic.ts";
import { BackIcon } from "../ui/icons.tsx";

/** How often a down panel re-asks, so the panel appears on its own once pcnode starts. */
const PROBE_MS = 4000;

/** The PC's own peripherals page — screen glance, volume, brightness, display off, mic and camera clips — served by the pcnode sidecar and embedded whole.
 * The frame is mounted only while the panel answers: when the sidecar is down the proxy returns a JSON 502, and the phone
 * would show that raw text inside the frame and recover from nothing on its own. So a small fetch asks first, a down
 * panel gets a notice with its reason and re-asks every few seconds, and the frame appears by itself when pcnode starts. */
export function PcNode() {
  // Remounting the iframe is the reload: the panel re-reads its state and takes a fresh screen shot.
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState<string | null | undefined>(undefined); // undefined: the first check has not answered yet
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  const probe = useCallback(async () => {
    let status: number | null = null;
    let message: string | null = null;
    try {
      const res = await fetch("/pcnode/", { cache: "no-store" });
      status = res.status;
      if (!res.ok) message = ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? null;
    } catch {
      status = null; // the dashboard itself did not answer
    }
    if (alive.current) setNote(pcPanelNote(status, message));
  }, []);
  useEffect(() => { void probe(); }, [probe, attempt]);
  useEffect(() => {
    if (!note) return; // up (or not yet checked): nothing to retry — the first check runs on its own
    const t = setInterval(() => { if (document.visibilityState === "visible") void probe(); }, PROBE_MS);
    return () => clearInterval(t);
  }, [note, probe]);
  return (
    <div className="pane">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to panes" data-track="Back to panes" onClick={() => go("#/panes")}><BackIcon /></button>
        <h1>This PC<small>screen, sound, display</small></h1>
        <button data-track="Reload the PC panel" onClick={() => setAttempt((n) => n + 1)}>Reload</button>
      </header>
      {note ? (
        <div className="notice" role="alert">
          {note}
          <div className="actions" style={{ justifyContent: "center" }}>
            <button className="primary" style={{ minHeight: 44 }} data-track="Retry the PC panel" onClick={() => setAttempt((n) => n + 1)}>Retry</button>
          </div>
        </div>
      ) : note === undefined ? (
        <div className="notice">Checking the PC panel…</div>
      ) : (
        <div className="terminal-wrap">
          <iframe key={attempt} className="pc-frame" src="/pcnode/" title="PC peripherals panel" />
        </div>
      )}
    </div>
  );
}
