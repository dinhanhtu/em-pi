// Active palette (morning-dew, nordic-glacier, sanzo-wada, studio), tint strength (--k),
// and live weather slot (0..5) for Sanzo Wada aurora. Inside the Android app, the bridge
// is the source of truth and pushes/syncs {theme, mode, look, weatherSlot}; in a standalone
// browser, localStorage remembers the user's palette/tint and hour-of-day picks 0/5 weather.
import { appBridge } from "./appBridge.ts";

export const LOOKS = ["original", "moderate", "colorful"] as const;
export type Look = (typeof LOOKS)[number];
export const LOOK_LABELS: Record<Look, string> = {
  original: "Original",
  moderate: "Moderate",
  colorful: "Colorful",
};

export const PALETTES = ["morning-dew", "nordic-glacier", "sanzo-wada", "studio"] as const;
export type PaletteId = (typeof PALETTES)[number];
export const PALETTE_LABELS: Record<PaletteId, string> = {
  "morning-dew": "Morning Dew",
  "nordic-glacier": "Nordic Glacier",
  "sanzo-wada": "Sanzo Wada",
  studio: "Studio",
};

export type Mode = "auto" | "light" | "dark";
const MODES = ["auto", "light", "dark"] as const;

const LOOK_KEY = "em-pi-look";
const PALETTE_KEY = "em-pi-palette";
export const CHANGED = "em-pi-look";
export const PALETTE_CHANGED = "em-pi-palette";
export const MODE_SYNC = "em-pi-mode-sync";

function lookFromIndex(n: unknown): Look | null {
  return typeof n === "number" ? LOOKS[n] ?? null : null;
}

function paletteFromIndex(n: unknown): PaletteId | null {
  return typeof n === "number" ? PALETTES[n] ?? null : null;
}

function modeFromBridge(m: unknown): Mode | null {
  if (m === "system") return "auto";
  return MODES.find((x) => x === m) ?? null;
}

function weatherByHour(hour = new Date().getHours()): number {
  return hour < 6 || hour >= 19 ? 5 : 0;
}

function clampWeather(n: unknown): number | null {
  if (typeof n !== "number" || !Number.isFinite(n)) return null;
  return Math.max(0, Math.min(5, Math.round(n)));
}

let liveWeather: number | null = null;

export function currentLook(): Look {
  const saved = localStorage.getItem(LOOK_KEY);
  return LOOKS.find((l) => l === saved) ?? "colorful";
}

export function currentPalette(): PaletteId {
  const saved = localStorage.getItem(PALETTE_KEY);
  return PALETTES.find((p) => p === saved) ?? "morning-dew";
}

export function currentWeather(): number {
  return liveWeather ?? weatherByHour();
}

function applyLook(look: Look): void {
  if (look === "colorful") document.documentElement.removeAttribute("data-look");
  else document.documentElement.dataset.look = look;
}

function applyPalette(palette: PaletteId): void {
  document.documentElement.dataset.palette = palette;
}

function applyWeather(slot: number): void {
  document.documentElement.dataset.weather = String(slot);
}

export function setTab(tab: string): void {
  if (tab === "panes" || tab === "sessions" || tab === "tasks" || tab === "stats") {
    document.documentElement.dataset.tab = tab;
  }
}

/** Applies a look (--k tint), remembers it and, with `tell`, passes it to the app. */
export function setLook(look: Look, tell = true): void {
  localStorage.setItem(LOOK_KEY, look);
  applyLook(look);
  window.dispatchEvent(new Event(CHANGED));
  if (tell) appBridge()?.send("setLook", { look: LOOKS.indexOf(look) });
}

/** Applies a palette, remembers it and, with `tell`, passes it to the app. */
export function setPalette(palette: PaletteId, tell = true): void {
  localStorage.setItem(PALETTE_KEY, palette);
  applyPalette(palette);
  window.dispatchEvent(new Event(PALETTE_CHANGED));
  if (tell) appBridge()?.send("setPalette", { theme: PALETTES.indexOf(palette) });
}

/** Updates the live weather slot used by Sanzo Wada aurora (0..5). */
export function setWeather(slot: number): void {
  const next = clampWeather(slot);
  if (next === null) return;
  liveWeather = next;
  applyWeather(next);
}

function applyBridgePalette(r: { theme?: unknown; mode?: unknown; look?: unknown; weatherSlot?: unknown } | null | undefined): void {
  if (!r) return;
  const palette = paletteFromIndex(r.theme);
  if (palette) setPalette(palette, false);
  const look = lookFromIndex(r.look);
  if (look) setLook(look, false);
  const weather = clampWeather(r.weatherSlot);
  if (weather !== null) setWeather(weather);
  const mode = modeFromBridge(r.mode);
  if (mode) window.dispatchEvent(new CustomEvent<Mode>(MODE_SYNC, { detail: mode }));
}

export function initLook(): void {
  applyLook(currentLook());
  applyPalette(currentPalette());
  applyWeather(currentWeather());
  const bridge = appBridge();
  if (!bridge) return;
  const sync = () =>
    void bridge
      .call<{ theme?: unknown; mode?: unknown; look?: unknown; weatherSlot?: unknown }>("palette")
      .then(applyBridgePalette, () =>
        bridge.call<{ look?: unknown }>("look").then((r) => {
          const look = lookFromIndex(r?.look);
          if (look) setLook(look, false);
        }, () => {}),
      );
  sync();
  bridge.onEvent((e) => {
    if (e.event === "palette") {
      applyBridgePalette({ theme: e.theme, mode: e.mode, look: e.look, weatherSlot: e.weatherSlot });
    } else if (e.event === "look") {
      const look = lookFromIndex(e.look);
      if (look) setLook(look, false);
    }
  });
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && sync());
}
