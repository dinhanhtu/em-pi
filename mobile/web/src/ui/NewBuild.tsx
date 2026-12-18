import { useEffect, useState } from "react";
import { bundleOf, holdsUnsavedText, isNewBuild, reloadButton, reloadsOnMove, reloadsQuietly, reloadsWhenIdle } from "../buildLogic.ts";
import { micLabel } from "../micLogic.ts";
import { screenName } from "../usageLogic.ts";

const CHECK_MS = 300_000;
const IDLE_POLL_MS = 5_000;
const TOUCH_EVENTS = ["pointerdown", "keydown", "scroll", "wheel", "touchstart"] as const;

const BOXES = "textarea, input[type=text], input[type=search], input[type=password], input:not([type])";

/** Whether any text box on the page, or in a same-origin frame (the Pi panel's own forms), has something in it that is only in the page: a box marked `data-kept` saves its text on the phone. */
const boxHoldsText = (): boolean =>
  [document, ...[...document.querySelectorAll("iframe")].flatMap((f) => { try { return f.contentDocument ? [f.contentDocument] : []; } catch { return []; } })]
    .some((d) => holdsUnsavedText([...d.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(BOXES)].map((b) => ({ value: b.value, kept: b.hasAttribute("data-kept") }))));

/** A recording or a transcription in progress lives only in the page. */
const micBusy = (): boolean => [...document.querySelectorAll(".mic-btn")].some((b) => b.getAttribute("aria-label") !== micLabel("idle"));

/** Offers a reload once the server serves a newer build than the one this page loaded. */
export function NewBuild() {
  const [served, setServed] = useState<string | null>(null);
  const [later, setLater] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
  useEffect(() => {
    const running = bundleOf(document.head.innerHTML);
    if (!running) return;
    const check = async (ev?: Event) => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/index.html", { cache: "no-store" });
        const next = res.ok ? bundleOf(await res.text()) : null;
        const fresh = isNewBuild(running, next);
        // Every restart of the dashboard cost a tap on the banner (39 in three days); coming back to the list or a pane is a free moment to take it.
        if (fresh && ev?.type === "visibilitychange" && reloadsQuietly(screenName(location.hash), document.activeElement?.tagName ?? "", boxHoldsText())) return location.reload();
        setServed(fresh ? next : null);
      } catch {}
    };
    void check();
    const timer = setInterval(check, CHECK_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  // The banner stood unanswered and the person moved on: the next list or pane takes the new build, so the tap was never needed.
  useEffect(() => {
    if (!served) return;
    const moved = () => {
      if (reloadsOnMove(served, later, screenName(location.hash), document.activeElement?.tagName ?? "", boxHoldsText())) location.reload();
    };
    addEventListener("hashchange", moved);
    return () => removeEventListener("hashchange", moved);
  }, [served, later]);
  // Staying on one screen while agents rebuild never hits the two moments above, so a page left alone for a while takes the build too.
  useEffect(() => {
    if (!served) return;
    let touched = Date.now();
    const touch = () => { touched = Date.now(); };
    for (const ev of TOUCH_EVENTS) addEventListener(ev, touch, { capture: true, passive: true });
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (reloadsWhenIdle(served, later, screenName(location.hash), document.activeElement?.tagName ?? "", boxHoldsText(), Date.now() - touched, micBusy())) location.reload();
    }, IDLE_POLL_MS);
    return () => {
      clearInterval(timer);
      for (const ev of TOUCH_EVENTS) removeEventListener(ev, touch, { capture: true });
    };
  }, [served, later]);
  if (!served || later === served) return null;
  const reload = reloadButton(reloading);
  return (
    <div className="new-build" role="status">
      <span>A new version is ready.</span>
      <button type="button" data-track="Reload for new version" disabled={reload.disabled} onClick={() => { setReloading(true); location.reload(); }}>{reload.label}</button>
      <button type="button" data-track="Not now for new version" onClick={() => setLater(served)}>Not now</button>
    </div>
  );
}
