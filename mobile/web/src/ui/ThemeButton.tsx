import { useState } from "react";
import { appBridge } from "../appBridge.ts";
import { initLook } from "../look.ts";
import { LookButton } from "./LookButton.tsx";
import { ThemeIcon } from "./icons.tsx";

type Theme = "auto" | "light" | "dark";
const KEY = "em-pi-theme";
const NEXT: Record<Theme, Theme> = { auto: "light", light: "dark", dark: "auto" };
const THEME_COLOR = { dark: "#090d12", light: "#eaf0f2" } as const;

let currentTheme: Theme = "auto";

function syncThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (!meta) return;
  const effective = currentTheme === "auto"
    ? (window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")
    : currentTheme;
  meta.setAttribute("content", THEME_COLOR[effective]);
  appBridge()?.send("bar.light", effective === "light"); // the app's status bar icons must read on the page behind them
}

function apply(t: Theme) {
  currentTheme = t;
  if (t === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.dataset.theme = t;
  syncThemeColor();
}

export function initTheme(): void {
  initLook();
  apply((localStorage.getItem(KEY) as Theme | null) ?? "auto");
  window.matchMedia("(prefers-color-scheme: light)").addEventListener("change", syncThemeColor);
}

export function ThemeButton() {
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem(KEY) as Theme | null) ?? "auto");
  const cycle = () => {
    const next = NEXT[theme];
    localStorage.setItem(KEY, next);
    apply(next);
    setTheme(next);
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
