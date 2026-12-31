import { useCallback, useEffect, useRef, useState } from "react";
import { go } from "../router.ts";
import { backTabHash } from "../tabMemory.ts";
import { pcPanelNote, PANEL_RELOAD_SETTLE_MS, panelHealthAnswer, panelReloadHint, panelRetryHint } from "../logic.ts";
import { BackIcon } from "../ui/icons.tsx";
import { followTheme } from "../pcTheme.ts";

/** How often the panel asks: while it is down, so it appears on its own once pcnode starts; while it is up, a
 * cheap `/health` ask that catches the sidecar dying mid-visit. */
const PROBE_MS = 4000;

/** The liveness ask of a mounted frame: pcnode answers `/health` with a word, no page work behind it. */
async function askHealth(): Promise<"ok" | "ask" | "none"> {
  try {
    const res = await fetch("/pcnode/health", { cache: "no-store" });
    return panelHealthAnswer(res.status);
  } catch {
    return panelHealthAnswer(null); // the dashboard itself did not answer

  }
}

/** The PC's own peripherals page — screen glance, volume, brightness, display off, mic and camera clips — served by the pcnode sidecar and embedded whole.
 * The frame is mounted only while the panel answers: when the sidecar is down the proxy returns a JSON 502, and the phone
 * would show that raw text inside the frame and recover from nothing on its own. So a small fetch asks first, a down
 * panel gets a notice with its reason and re-asks every few seconds, and the frame appears by itself when pcnode starts.
 * While the frame is open the same few seconds keep a heartbeat on the sidecar's cheap `/health`, so a sidecar that
 * dies mid-visit is caught the same way: the page check confirms it and the notice replaces the frame.
 *
 * While the notice stands it shows its work like the Pi panel does: the tap reads *Checking…* until the ask answers,
 * the line under it counts down to the panel's next ask of its own, and returning to the page re-asks at once. The
 * header's *Reload* holds a tap the same way the Pi panel's does: *Reloading…* until the new frame reports its page,
 * so a burst of taps cannot stack reloads and blank the panel over and over. */
export function PcNode() {
  // Remounting the iframe is the reload: the panel re-reads its state and takes a fresh screen shot.
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState<string | null | undefined>(undefined); // undefined: the first check has not answered yet
  const [asking, setAsking] = useState(false); // an ask is in flight: the Retry button shows it and takes no tap
  const [reloadAt, setReloadAt] = useState(0); // a Reload tap put the button to work at this moment; 0: idle
  const nextAsk = useRef(0); // when the panel will re-ask by itself; the down notice counts down to it
  const [, setTick] = useState(0); // one re-render a second while down, to move that count
  const alive = useRef(true);
  const healthless = useRef(false); // an older pcnode answers no /health: the page check alone keeps the beat
  const unfollow = useRef<(() => void) | null>(null);
  useEffect(() => () => { alive.current = false; unfollow.current?.(); }, []);
  const probe = useCallback(async () => {
    nextAsk.current = Date.now() + PROBE_MS; // whatever happens next, this is when the panel will ask again
    setAsking(true);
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
    if (alive.current) setAsking(false);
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
          if (state === "none") healthless.current = true; // an older pcnode: the page check is the heartbeat now
          if (state !== "ok") void probe();
        });
        return;
      }
      void probe(); // down (or not yet checked): re-ask the page so the panel returns on its own
    }, PROBE_MS);
    return () => clearInterval(t);
    // attempt is a dep so a Retry re-phases the panel's own asking with the countdown the tap just moved
  }, [note, attempt, probe]);
  // While the notice stands, the countdown moves once a second, and coming back to the page asks at once instead of
  // waiting out the interval.
  useEffect(() => {
    if (typeof note !== "string") return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    const back = () => {
      if (document.visibilityState === "visible") void probe();
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", back);
    };
  }, [note, probe]);
  // A reload whose frame never reports — a frame hung on a pcnode that is going down — lets go of the button on its own.
  useEffect(() => {
    if (!reloadAt) return;
    const t = setTimeout(() => setReloadAt(0), PANEL_RELOAD_SETTLE_MS);
    return () => clearTimeout(t);
  }, [reloadAt]);
  const retry = panelRetryHint({ asking, nextAsk: nextAsk.current, now: Date.now() });
  const reload = panelReloadHint({ startedAt: reloadAt, now: Date.now() });
  return (
    <div className="pane">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to the tab you came from" data-track="Back to the tab you came from" onClick={() => go(backTabHash())}><BackIcon /></button>
        <h1>This PC<small>screen, sound, display</small></h1>
        <button data-track="Reload the PC panel" disabled={reload.busy} onClick={() => {
          if (reload.busy) return; // a reload is already standing: further taps would only blank the frame again
          setReloadAt(Date.now());
          setAttempt((n) => n + 1);
        }}>{reload.label}</button>
      </header>
      {note ? (
        <div className="notice" role="alert">
          {note}
          <div className="actions" style={{ justifyContent: "center" }}>
            <button className="primary" style={{ minHeight: 44 }} disabled={retry.busy} data-track="Retry the PC panel" onClick={() => setAttempt((n) => n + 1)}>{retry.label}</button>
          </div>
          {retry.hint && <div className="retry-hint">{retry.hint}</div>}
        </div>
      ) : note === undefined ? (
        <div className="notice">Checking the PC panel…</div>
      ) : (
        <div className="terminal-wrap">
          <iframe key={attempt} className="pc-frame" src="/pcnode/" title="PC peripherals panel" onLoad={(e) => {
            setReloadAt(0);
            unfollow.current?.();
            unfollow.current = followTheme(e.currentTarget); // the panel wears the dashboard's palette, not its own
          }} />
        </div>
      )}
    </div>
  );
}
