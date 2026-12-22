// Reports what the dashboard is used for to its own server (see mobile/usage.ts); nothing goes anywhere else. A switch on the
// Stats screen turns it off for this browser.

import { LabelEcho, Outage, RageTaps, apiLabel, errorLabel, isFieldTap, screenName, tapLabel, worthReporting } from "./usageLogic.ts";

const OFF_KEY = "emPiNoUsage";
const FLUSH_AT = 20;
const FLUSH_MS = 30_000;
type Kind = "view" | "dwell" | "tap" | "rage" | "error" | "apifail";
interface Ev { t: number; k: Kind; l: string; ms?: number }

let queue: Ev[] = [];

export const usageOn = (): boolean => localStorage.getItem(OFF_KEY) !== "1";
export function setUsageOn(on: boolean): void {
  if (on) localStorage.removeItem(OFF_KEY);
  else {
    localStorage.setItem(OFF_KEY, "1");
    queue = [];
  }
}

export function flush(): void {
  if (queue.length === 0) return;
  const events = queue.splice(0, 50);
  // A raw fetch: a failure to report must never be reported, and the page may be closing.
  fetch("/api/usage", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ events }), keepalive: true })
    .then((res) => {
      if (!res.ok && res.status >= 500) queue = [...events, ...queue].slice(0, 200);
    })
    .catch(() => {
      queue = [...events, ...queue].slice(0, 200); // offline: try again with the next batch
    });
}

export function track(k: Kind, l: string, ms?: number): void {
  if (!usageOn() || !l) return;
  queue.push({ t: Date.now(), k, l, ...(ms ? { ms } : {}) });
  if (queue.length >= FLUSH_AT) flush();
}

const outage = new Outage();

/** Called by the request helpers on an answer; only the failures that mean something are kept. `gatewayPage`: the tunnel answered, not the dashboard. */
export function reportRequest(method: string, url: string, status: number, gatewayPage: boolean): void {
  const down = outage.seen(status, gatewayPage, apiLabel(method, url, status));
  if (down) track("apifail", down);
  else if (!gatewayPage && worthReporting(status, url, method)) track("apifail", apiLabel(method, url, status));
}

export function startUsage(): void {
  const rage = new RageTaps();
  let screen = screenName(location.hash);
  let shownAt = document.visibilityState === "visible" ? Date.now() : 0;
  let visibleMs = 0;
  const closeScreen = () => {
    if (shownAt) visibleMs += Date.now() - shownAt;
    shownAt = 0;
    if (visibleMs > 1000) track("dwell", screen, visibleMs);
    visibleMs = 0;
  };
  track("view", screen);

  addEventListener("hashchange", () => {
    closeScreen();
    screen = screenName(location.hash);
    shownAt = document.visibilityState === "visible" ? Date.now() : 0;
    track("view", screen);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      closeScreen();
      flush();
    } else shownAt = Date.now();
  });
  addEventListener("pagehide", flush);
  const echo = new LabelEcho();
  document.addEventListener(
    "click",
    (e) => {
      const target = e.target as Element | null;
      const el = target?.closest?.("button, a, summary, [role=button], [role=tab], label");
      if (!el || !target || isFieldTap(target.tagName.toLowerCase(), target.getAttribute("type") ?? "")) return;
      if (el.tagName === "LABEL" && echo.isEcho(el, Date.now())) return;
      const label = tapLabel({
        tag: el.tagName.toLowerCase(),
        aria: el.getAttribute("aria-label"),
        title: el.getAttribute("title"),
        track: el.getAttribute("data-track"),
        text: el.textContent ?? "",
        control: el.tagName === "LABEL" ? el.querySelector("[aria-label]")?.getAttribute("aria-label") : null,
        cls: el.classList[0] ?? "",
      });
      track("tap", label);
      if (rage.hit(el, Date.now(), el.closest("[data-keyboard]") !== null)) track("rage", label);
    },
    true,
  );
  addEventListener("error", (e) => track("error", errorLabel(String(e.message || "script error"), screen)));
  addEventListener("unhandledrejection", (e) => track("error", errorLabel(String((e.reason as Error | undefined)?.message ?? e.reason ?? "rejected"), screen)));
  setInterval(flush, FLUSH_MS);
}
