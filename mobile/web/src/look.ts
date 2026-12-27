// How strongly the pages are tinted. The CSS scales every tint by `--k` (see base.css); the Android app keeps the same choice
// for its native screens, so inside the app the app's value wins and a change here is told to it.
import { appBridge } from "./appBridge.ts";

export const LOOKS = ["original", "moderate", "colorful"] as const;
export type Look = (typeof LOOKS)[number];
const KEY = "em-pi-look";
export const CHANGED = "em-pi-look";

function fromIndex(n: unknown): Look | null {
  return typeof n === "number" ? LOOKS[n] ?? null : null;
}

export function currentLook(): Look {
  const saved = localStorage.getItem(KEY);
  return LOOKS.find((l) => l === saved) ?? "colorful";
}

function apply(look: Look): void {
  if (look === "colorful") document.documentElement.removeAttribute("data-look");
  else document.documentElement.dataset.look = look;
}

/** Applies a look, remembers it and, with `tell`, passes it to the app. */
export function setLook(look: Look, tell = true): void {
  localStorage.setItem(KEY, look);
  apply(look);
  window.dispatchEvent(new Event(CHANGED));
  if (tell) appBridge()?.send("setLook", { look: LOOKS.indexOf(look) });
}

export function initLook(): void {
  apply(currentLook());
  const bridge = appBridge();
  if (!bridge) return;
  const sync = () =>
    void bridge.call<{ look?: unknown }>("look").then((r) => {
      const look = fromIndex(r?.look);
      if (look) setLook(look, false);
    }, () => {});
  sync();
  bridge.onEvent((e) => {
    const look = e.event === "look" ? fromIndex(e.look) : null;
    if (look) setLook(look, false);
  });
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && sync());
}
