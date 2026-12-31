import { useEffect, useState } from "react";
import { appBridge } from "../appBridge.ts";
import { MODE_SYNC, PALETTE_CHANGED, initLook, type Mode } from "../look.ts";

const KEY = "em-pi-theme";

let currentTheme: Mode = "auto";

function effectiveMode(): "light" | "dark" {
  const attr = document.documentElement.dataset.theme;
  if (attr === "light" || attr === "dark") return attr;
  return currentTheme === "auto"
    ? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")
    : currentTheme;
}

export function syncThemeColor(): void {
  const effective = effectiveMode();
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    const styles = getComputedStyle(document.documentElement);
    const palBg = styles.getPropertyValue(effective === "light" ? "--bg-light" : "--bg-dark").trim();
    const bg = palBg || getComputedStyle(document.body).backgroundColor.trim() || styles.getPropertyValue("--bg").trim();
    if (bg && !bg.includes("light-dark(")) meta.setAttribute("content", bg);
  }
  appBridge()?.send("bar.light", effective === "light"); // the app's status bar icons must read on the page behind them
}

function apply(t: Mode): void {
  currentTheme = t;
  if (t === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.dataset.theme = t;
  syncThemeColor();
}

export function initTheme(): void {
  apply((localStorage.getItem(KEY) as Mode | null) ?? "auto");
  initLook();
  syncThemeColor();
  window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", syncThemeColor);
  window.addEventListener(PALETTE_CHANGED, syncThemeColor);
  window.addEventListener(MODE_SYNC, (e) => {
    const mode = (e as CustomEvent<Mode>).detail;
    if (mode !== "auto" && mode !== "light" && mode !== "dark") return;
    localStorage.setItem(KEY, mode);
    apply(mode);
  });
}

export const MODE_LABELS: Record<Mode, string> = { auto: "System", light: "Light", dark: "Dark" };

/** The Light/Dark/System choice, kept in step with the app, which can change it from its own screens while the page is open. */
export function useMode(): [Mode, (next: Mode) => void] {
  const [mode, setShown] = useState<Mode>(() => (localStorage.getItem(KEY) as Mode | null) ?? "auto");
  useEffect(() => {
    const sync = (e: Event) => {
      const next = (e as CustomEvent<Mode>).detail;
      if (next === "auto" || next === "light" || next === "dark") setShown(next);
    };
    window.addEventListener(MODE_SYNC, sync);
    return () => window.removeEventListener(MODE_SYNC, sync);
  }, []);
  const set = (next: Mode) => {
    localStorage.setItem(KEY, next);
    apply(next);
    setShown(next);
    appBridge()?.send("setPalette", { mode: next });
  };
  return [mode, set];
}
