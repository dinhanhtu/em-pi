/** A desktop window this narrow or short reads as cramped: the stacked bars leave little room for the transcript. */
export const MINI_W = 760;
export const MINI_H = 640;

/** "auto" follows the window size (only on a desktop, never a phone); "on"/"off" are a manual choice that sticks. */
export type MiniMode = "auto" | "on" | "off";
export const MINI_MODES: readonly MiniMode[] = ["auto", "on", "off"];

/** The window is small enough to want the compact layout, and it is a desktop (a fine pointer), not a phone.
 * A phone is already the compact layout and always narrow, so it must not be pulled into mini by size alone. */
export function miniAuto(desktop: boolean, w: number, h: number): boolean {
  return desktop && (w < MINI_W || h < MINI_H);
}

/** Whether the pane shows compact now: a manual "on", or "auto" while the window is small. */
export function miniActive(mode: MiniMode, auto: boolean): boolean {
  return mode === "on" || (mode === "auto" && auto);
}

/** The next mode for the toggle: auto pins the opposite of what it shows now (pinning what is already shown changes nothing on screen, and the hint promises the opposite), on pins off, and off releases back to auto. */
export function nextMode(mode: MiniMode, active: boolean): MiniMode {
  return mode === "auto" ? (active ? "off" : "on") : mode === "on" ? "off" : "auto";
}

/** Why the button reads the way it does, so a long-press/title can explain the tri-state. */
export function miniHint(mode: MiniMode, active: boolean): string {
  if (mode === "on") return "Compact layout is on (forced). Tap to turn it off.";
  if (mode === "off") return "Compact layout is off (forced). Tap to follow the window size again.";
  return active ? "Compact layout is on for this window size. Tap to force it off." : "Compact layout turns on for a small window. Tap to force it on.";
}
