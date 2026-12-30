import { useEffect, useState } from "react";
import { appBridge } from "../appBridge.ts";
import { MODE_SYNC, PALETTE_CHANGED, initLook, type Mode } from "../look.ts";
import { LookButton } from "./LookButton.tsx";
import { ThemeIcon } from "./icons.tsx";

const KEY = "em-pi-theme";
const NEXT: Record<Mode, Mode> = { auto: "light", light: "dark", dark: "auto" };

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

export function ThemeButton() {
  const [theme, setTheme] = useState<Mode>(() => (localStorage.getItem(KEY) as Mode | null) ?? "auto");
  useEffect(() => {
    const sync = (e: Event) => {
      const mode = (e as CustomEvent<Mode>).detail;
      if (mode === "auto" || mode === "light" || mode === "dark") setTheme(mode);
    };
    window.addEventListener(MODE_SYNC, sync);
    return () => window.removeEventListener(MODE_SYNC, sync);
  }, []);
  const cycle = () => {
    const next = NEXT[theme];
    localStorage.setItem(KEY, next);
    apply(next);
    setTheme(next);
    appBridge()?.send("setPalette", { mode: next });
  };
  return (
    <>
      <LookButton />
      <button className="icon-btn" aria-label={`Theme: ${theme}. Tap to change`} title={`Theme: ${theme}`} onClick={cycle}>
        <ThemeIcon />
      </button>
    </>
  );
}
