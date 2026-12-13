import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from "react";
import { go } from "../router.ts";
import { backTabHash } from "../tabMemory.ts";
import { panelHealthAnswer, panelPageOf, piPanelNote } from "../logic.ts";
import { panelPage, rememberPanelPage } from "../panelPages.ts";
import { BackIcon } from "../ui/icons.tsx";

/** How often the panel asks: while it is down, so it appears by itself once the Pi boots or the network heals;
 * while it is up, a liveness ask that catches the Pi dying mid-visit. */
const PROBE_MS = 5000;

/** The panel's own top — the player page — which is also where a visit starts when nothing was left. */
const PI_TOP = "/pi/";

/** The page ask behind the panel: the status of `at` and the proxy's own words when it refused. */
async function askPage(at: string): Promise<{ status: number | null; message: string | null }> {
  try {
    const res = await fetch(at, { cache: "no-store" });
    let message: string | null = null;
    if (!res.ok) message = ((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? null;
    return { status: res.status, message };
  } catch {
    return { status: null, message: null }; // the dashboard itself did not answer
  }
}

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
 * the heartbeat.
 *
 * The panel also stays on the page you were reading: the framed page reports its own address (same-origin behind the
 * proxy), so the page you left it at is what a return, a Reload or a down-and-heal brings back, and a page the Pi no
 * longer serves comes back at its top instead of reading as a dead panel. */
export function PiDash() {
  // Remounting the iframe is the reload: the Pi's page re-reads its state from the top.
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState<string | null | undefined>(undefined); // undefined: the first check has not answered yet
  const alive = useRef(true);
  const healthless = useRef(false); // a Pi that answers no /health: the page check alone keeps the beat
  const where = useRef<string>(panelPage("pi") ?? PI_TOP); // the page the panel stands at, followed as the frame moves
  const [at, setAt] = useState<string>(where.current); // what the frame is mounted at; it does not follow in-frame taps
  useEffect(() => () => { alive.current = false; }, []);
  const check = useCallback(async (target: string) => {
    const asked = await askPage(target);
    if (!alive.current) return;
    if (asked.status === 404 && target !== PI_TOP) {
      // A kept page the Pi no longer serves is not a dead panel: ask its top, and open there when that answers.
      const top = await askPage(PI_TOP);
      if (!alive.current) return;
      if (top.status !== null && top.status >= 200 && top.status < 400) {
        rememberPanelPage("pi", null);
        where.current = PI_TOP;
        setAt(PI_TOP);
      }
      setNote(piPanelNote(top.status, top.message));
      return;
    }
    // A panel that answers again is mounted where it stood, not where the visit first opened.
    if (asked.status !== null && asked.status >= 200 && asked.status < 400) setAt(target);
    setNote(piPanelNote(asked.status, asked.message));
  }, []);
  useEffect(() => { void check(where.current); }, [check, attempt]);
  /** The frame moved (a tab in its own bar, a link): keep the page it stands on, so coming back lands here. */
  const keepPage = useCallback((event: SyntheticEvent<HTMLIFrameElement>) => {
    let href: string;
    try {
      href = event.currentTarget.contentWindow?.location.href ?? "";
    } catch {
      return; // the frame left this app's origin: there is nothing readable to keep
    }
    if (!/^https?:/i.test(href)) return; // the blank document shown before the panel's own page arrives
    const page = panelPageOf(href);
    rememberPanelPage("pi", page);
    where.current = page ?? PI_TOP;
  }, []);
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (note === null && !healthless.current) {
        // The frame is up: a refused liveness ask never takes it on its own — the page check says why, so a
        // blip keeps the frame and a real death replaces it with the notice.
        void askHealth().then((state) => {
          if (!alive.current) return;
          if (state === "none") healthless.current = true; // this Pi has no /health: the page check is the heartbeat now
          if (state !== "ok") void check(where.current);
        });
        return;
      }
      void check(where.current); // down (or not yet checked): re-ask the page so the panel returns on its own
    }, PROBE_MS);
    return () => clearInterval(t);
  }, [note, check]);
  // Reload and Retry both re-read the page you are on, not the panel's top.
  const remount = useCallback(() => {
    setAt(where.current);
    setAttempt((n) => n + 1);
  }, []);
  return (
    <div className="pane">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to the tab you came from" data-track="Back to the tab you came from" onClick={() => go(backTabHash())}><BackIcon /></button>
        <h1>Pi<small>player, library, Wi-Fi</small></h1>
        <button data-track="Reload the Pi panel" onClick={remount}>Reload</button>
      </header>
      {note ? (
        <div className="notice" role="alert">
          {note}
          <div className="actions" style={{ justifyContent: "center" }}>
            <button className="primary" style={{ minHeight: 44 }} data-track="Retry the Pi panel" onClick={remount}>Retry</button>
          </div>
        </div>
      ) : note === undefined ? (
        <div className="notice">Checking the Pi panel…</div>
      ) : (
        <div className="pi-frame-wrap">
          <iframe key={attempt} className="pc-frame" src={at} title="Raspberry Pi dashboard" onLoad={keepPage} />
        </div>
      )}
    </div>
  );
}
