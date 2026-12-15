import { useCallback, useEffect, useRef, useState, type SyntheticEvent } from "react";
import { go } from "../router.ts";
import { backTabHash } from "../tabMemory.ts";
import { PANEL_RELOAD_SETTLE_MS, panelHealthAnswer, panelPageOf, panelReloadHint, panelRetryHint, piAutoLabel, piAutoRefreshDue, piPanelNote } from "../logic.ts";
import { useStoredFlag } from "../hooks.ts";
import { panelPlace, rememberPanelPlace } from "../panelPages.ts";
import { directSrc, pickDirect } from "../piDirect.ts";
import { BackIcon } from "../ui/icons.tsx";

/** How often the panel asks: while it is down, so it appears by itself once the Pi boots or the network heals;
 * while it is up, a liveness ask that catches the Pi dying mid-visit. */
const PROBE_MS = 5000;

/** The panel's own top — the player page — which is also where a visit starts when nothing was left. */
const PI_TOP = "/pi/";
/** Gestures inside the frame that say the reader is using the page, not just watching it. */
const TOUCH_TYPES = ["pointerdown", "touchstart", "keydown", "wheel"];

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
 * `/pi/`. The phone then needs nothing but em-pi: the Pi's own name is tailnet-only, so a phone without Tailscale
 * cannot reach it, and a cross-origin frame gives the page no way to say why. Behind the proxy the panel is one
 * same-origin page, and its data is whatever the Pi is serving right now.
 *
 * When this host sits far from the Pi the proxy is slow, so a phone that reaches the Pi's own tailnet name
 * (`EM_PI_DIRECT_URL`) frames that instead and talks to the Pi itself. The choice is made when the frame mounts, and
 * the proxy is the fallback: a direct frame whose Pi stops answering is replaced by the proxied one. A direct frame
 * is cross-origin, so its page, scroll place and markup cannot be read — it keeps no place and takes no auto re-read
 * (the Pi's page refreshes its own live parts).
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
 * The panel also stays where you were reading: the framed page reports its own address (same-origin behind the
 * proxy), so the page you left it at — and how far down you had scrolled on it — is what a return, a Reload or a
 * down-and-heal brings back, and a page the Pi no longer serves comes back at its top instead of reading as dead.
 *
 * And it keeps itself fresh while you watch: the Pi's page refreshes the parts it marks live, but a static listing
 * (a Browse folder, the Library) sits at whatever it loaded, so a frame whose own markup has not moved for a minute
 * is re-read — at its scroll place — unless the reader touched inside it moments ago. A page that is updating itself
 * is never reloaded, and an *Auto* chip by *Reload* turns the whole thing off on that phone — it reads *Auto on* or
 * *Auto off* so a tap shows which way it left the panel, since a fill alone had four presses in two minutes — two in
 * the same second — against words that never moved.
 *
 * While the notice stands it also shows its work: a tap reads *Checking…* until the ask answers, the line under it
 * counts down to the panel's next ask of its own, and returning to the page re-asks at once — the panel was already
 * retrying every few seconds, and 27 Retry taps in one evening said nobody could tell. The header's *Reload* shows
 * its work the same way: a tap reads *Reloading…* and takes no further tap until the new frame reports its page,
 * so a burst of taps cannot stack reloads and blank the panel over and over. */
export function PiDash() {
  // Remounting the iframe is the reload: the Pi's page re-reads its state from the top.
  const [attempt, setAttempt] = useState(0);
  const [note, setNote] = useState<string | null | undefined>(undefined); // undefined: the first check has not answered yet
  const [asking, setAsking] = useState(false); // an ask is in flight: the Retry button shows it and takes no tap
  const [reloadAt, setReloadAt] = useState(0); // a Reload tap put the button to work at this moment; 0: idle
  const nextAsk = useRef(0); // when the panel will re-ask by itself; the down notice counts down to it
  const [, setTick] = useState(0); // one re-render a second while down, to move that count
  const alive = useRef(true);
  const healthless = useRef(false); // a Pi that answers no /health: the page check alone keeps the beat
  const where = useRef<string>(panelPlace("pi")?.page ?? PI_TOP); // the page the panel stands at, followed as the frame moves
  const [at, setAt] = useState<string>(where.current); // what the frame is mounted at; it does not follow in-frame taps
  const direct = useRef<string | null>(null); // the Pi's own origin the frame stands on; null: it stands on the proxy
  const [auto, setAuto] = useStoredFlag("pi-auto-refresh", true); // the panel re-reads a page that sits still
  const frame = useRef<HTMLIFrameElement | null>(null);
  const lastTouch = useRef(0); // a gesture inside the frame: the reader is using the page
  const lastChange = useRef(Date.now()); // the frame's own markup moved (its live regions refreshed)
  const savedScroll = useRef<{ page: string; y: number } | null>(null); // the place a re-read should take back
  const watching = useRef<MutationObserver | null>(null);
  const noteTouch = useCallback(() => { lastTouch.current = Date.now(); }, []);
  /** Keep the spot the frame stands at, so a phone that closes the app or dies mid-read comes back to it. The
   * panel's top is where every visit starts anyway, so a place is only kept for a page worth returning to. */
  const savePlace = useCallback(() => {
    if (where.current === PI_TOP) return;
    try {
      const y = frame.current?.contentWindow?.scrollY;
      if (typeof y === "number") rememberPanelPlace("pi", where.current, y);
    } catch {
      /* the frame left this origin: there is no readable place */
    }
  }, []);
  const lastSave = useRef(0);
  const dueSave = useRef(0);
  const noteScroll = useCallback(() => {
    const write = () => {
      dueSave.current = 0;
      lastSave.current = Date.now();
      savePlace();
    };
    const wait = lastSave.current + 500 - Date.now();
    if (wait <= 0) write();
    // one write per half a second: a flick costs one, and the rest it lands on is kept too
    else if (!dueSave.current) dueSave.current = window.setTimeout(write, wait);
  }, [savePlace]);
  useEffect(() => {
    const leave = () => savePlace(); // a reload or an app close saves the spot while the frame is still readable
    window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("beforeunload", leave);
      if (dueSave.current) window.clearTimeout(dueSave.current);
    };
  }, [savePlace]);
  useEffect(() => () => {
    alive.current = false;
    watching.current?.disconnect();
  }, []);
  const check = useCallback(async (target: string) => {
    nextAsk.current = Date.now() + PROBE_MS; // whatever happens next, this is when the panel will ask again
    setAsking(true);
    try {
      const own = await pickDirect();
      if (!alive.current) return;
      if (own && (!frame.current || direct.current)) {
        // The Pi answers on the phone's own path: the proxy's verdict is not this panel's, so it is not asked.
        direct.current = own;
        if (!frame.current) setAt(directSrc(own, target));
        setNote(null);
        return;
      }
      const wasDirect = direct.current !== null;
      direct.current = null;
      const asked = await askPage(target);
      if (!alive.current) return;
      if (wasDirect) {
        // The direct path died under a mounted frame: the proxied one takes its place, or the notice says why not.
        if (asked.status !== null && asked.status >= 200 && asked.status < 400) {
          setAt(target);
          setAttempt((n) => n + 1);
        }
        setNote(piPanelNote(asked.status, asked.message));
        return;
      }
      if (asked.status === 404 && target !== PI_TOP) {
        // A kept page the Pi no longer serves is not a dead panel: ask its top, and open there when that answers.
        const top = await askPage(PI_TOP);
        if (!alive.current) return;
        if (top.status !== null && top.status >= 200 && top.status < 400) {
          rememberPanelPlace("pi", null);
          where.current = PI_TOP;
          setAt(PI_TOP);
        }
        setNote(piPanelNote(top.status, top.message));
        return;
      }
      // A panel that answers again is mounted where it stood, not where the visit first opened. A frame that is
      // already up stands on that page — writing its src again would reload it out from under the reader, which is
      // what a heartbeat on a followed page must never do.
      if (asked.status !== null && asked.status >= 200 && asked.status < 400 && !frame.current) setAt(target);
      setNote(piPanelNote(asked.status, asked.message));
    } finally {
      if (alive.current) setAsking(false);
    }
  }, []);
  useEffect(() => { void check(where.current); }, [check, attempt]);
  // A frame that has just appeared gets its full minute before the auto-re-read, even if it stood down for longer.
  useEffect(() => { if (note === null) lastChange.current = Date.now(); }, [note]);
  /** The frame moved (a tab in its own bar, a link): keep the page it stands on, so coming back lands here. */
  const keepPage = useCallback((event: SyntheticEvent<HTMLIFrameElement>) => {
    setReloadAt(0); // the frame reported its page: the reload is done, and the button may take the next tap
    let href: string;
    try {
      href = event.currentTarget.contentWindow?.location.href ?? "";
    } catch {
      return; // the frame left this app's origin: there is nothing readable to keep
    }
    if (!/^https?:/i.test(href)) return; // the blank document shown before the panel's own page arrives
    const page = panelPageOf(href);
    // A re-read of the page you stand on keeps the spot you had read to; a move to another page starts at its top.
    rememberPanelPlace("pi", page, page !== null && page === where.current ? panelPlace("pi")?.y ?? 0 : 0);
    where.current = page ?? PI_TOP;
    const el = event.currentTarget;
    const win = el.contentWindow;
    if (win) {
      // noteTouch and noteScroll are stable, so re-loads onto the same window add each listener once.
      for (const type of TOUCH_TYPES) win.addEventListener(type, noteTouch, true);
      win.addEventListener("scroll", noteScroll, { passive: true });
    }
    const place = savedScroll.current;
    savedScroll.current = null;
    // a frame that remounted on its own (a death that healed) has no pending place in memory: the kept one says it
    const kept = panelPlace("pi");
    const back = place ?? (kept && kept.page === (page ?? PI_TOP) && kept.y > 0 ? kept : null);
    if (back !== null && back.page === (page ?? PI_TOP)) {
      try {
        win?.scrollTo(0, back.y);
      } catch {
        /* the frame left this origin between the save and the restore */
      }
    }
    // Watch the page refresh itself: while its live regions keep moving markup, the panel needs no re-read.
    watching.current?.disconnect();
    lastChange.current = Date.now();
    try {
      const mo = new MutationObserver(() => { lastChange.current = Date.now(); });
      if (el.contentDocument) mo.observe(el.contentDocument, { childList: true, characterData: true, attributes: true, subtree: true });
      watching.current = mo;
    } catch {
      watching.current = null; // a frame that left this origin cannot be watched
    }
  }, [noteTouch, noteScroll]);
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (direct.current) {
        // A frame on the Pi's own path is kept alive by that path: the proxy is not asked at all.
        void pickDirect(true).then((own) => {
          if (alive.current && !own) void check(where.current);
        });
        return;
      }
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
    // attempt is a dep so a Retry re-phases the panel's own asking with the countdown the tap just moved
  }, [note, attempt, check]);
  // While the notice stands, the countdown moves once a second, and coming back to the page asks at once instead of
  // waiting out the interval: a panel left down in another app re-checks the moment it is looked at again.
  useEffect(() => {
    if (typeof note !== "string") return;
    const t = setInterval(() => setTick((n) => n + 1), 1000);
    const back = () => {
      if (document.visibilityState === "visible") void check(where.current);
    };
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", back);
    };
  }, [note, check]);
  // A reload whose frame never reports — a frame hung on a Pi that is going down — lets go of the button on its own.
  useEffect(() => {
    if (!reloadAt) return;
    const t = setTimeout(() => setReloadAt(0), PANEL_RELOAD_SETTLE_MS);
    return () => clearTimeout(t);
  }, [reloadAt]);
  // Reload, Retry and the auto-re-read all re-read the page you are on, not the panel's top, and land where it stood.
  const remount = useCallback(() => {
    try {
      const y = frame.current?.contentWindow?.scrollY;
      savedScroll.current = typeof y === "number" && y > 0 ? { page: where.current, y } : null;
    } catch {
      savedScroll.current = null; // a frame that left this origin has no readable place
    }
    // A reload is where the way in is chosen again: the Pi's own address when the phone reaches it, else the proxy.
    void pickDirect().then((own) => {
      if (!alive.current) return;
      direct.current = own;
      setAt(own ? directSrc(own, where.current) : where.current);
      setAttempt((n) => n + 1);
    });
  }, []);
  useEffect(() => {
    const t = setInterval(() => {
      if (direct.current) return; // a cross-origin frame cannot be watched, and the Pi's page refreshes itself
      if (!piAutoRefreshDue({ auto, up: note === null, visible: document.visibilityState === "visible", now: Date.now(), lastTouch: lastTouch.current, lastChange: lastChange.current })) return;
      remount();
    }, PROBE_MS);
    return () => clearInterval(t);
  }, [auto, note, remount]);
  const retry = panelRetryHint({ asking, nextAsk: nextAsk.current, now: Date.now() });
  const reload = panelReloadHint({ startedAt: reloadAt, now: Date.now() });
  return (
    <div className="pane">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back to the tab you came from" data-track="Back to the tab you came from" onClick={() => go(backTabHash())}><BackIcon /></button>
        <h1>Pi<small>player, library, Wi-Fi</small></h1>
        <button className="chip-btn" data-track="Toggle Pi auto refresh" aria-pressed={auto} title={auto ? "The panel re-reads a page that sits still, once a minute while you watch. Tap to stop." : "Tap to let the panel re-read a page that sits still, once a minute while you watch."} onClick={() => setAuto(!auto)}>{piAutoLabel(auto)}</button>
        <button data-track="Reload the Pi panel" disabled={reload.busy} onClick={() => {
          if (reload.busy) return; // a reload is already standing: further taps would only blank the frame again
          setReloadAt(Date.now());
          remount();
        }}>{reload.label}</button>
      </header>
      {note ? (
        <div className="notice" role="alert">
          {note}
          <div className="actions" style={{ justifyContent: "center" }}>
            <button className="primary" style={{ minHeight: 44 }} disabled={retry.busy} data-track="Retry the Pi panel" onClick={remount}>{retry.label}</button>
          </div>
          {retry.hint && <div className="retry-hint">{retry.hint}</div>}
        </div>
      ) : note === undefined ? (
        <div className="notice">Checking the Pi panel…</div>
      ) : (
        <div className="pi-frame-wrap">
          {/* allow="microphone": /calibrate records a chirp from the phone's own mic, through this frame */}
          <iframe ref={frame} key={attempt} className="pc-frame" src={at} title="Raspberry Pi dashboard" allow="microphone" onLoad={keepPage} />
        </div>
      )}
    </div>
  );
}
