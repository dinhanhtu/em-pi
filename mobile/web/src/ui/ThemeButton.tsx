import { useState } from "react";
import { ThemeIcon } from "./icons.tsx";

type Theme = "auto" | "light" | "dark";
const KEY = "em-pi-theme";
const NEXT: Record<Theme, Theme> = { auto: "light", light: "dark", dark: "auto" };

function apply(t: Theme) {
  if (t === "auto") document.documentElement.removeAttribute("data-theme");
  else document.documentElement.dataset.theme = t;
}

export function initTheme(): void {
  apply((localStorage.getItem(KEY) as Theme | null) ?? "auto");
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
    <button className="icon-btn" aria-label={`Theme: ${theme}. Tap to change`} title={`Theme: ${theme}`} onClick={cycle}>
      <ThemeIcon />
    </button>
  );
}
