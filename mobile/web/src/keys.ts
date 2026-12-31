// Ctrl and Alt on the quick keys: tap one, then the key (or a letter typed in the message box) it applies to.

export interface Mods {
  ctrl: boolean;
  alt: boolean;
}
export const NO_MODS: Mods = { ctrl: false, alt: false };

/** A key held on screen keeps sending itself, as it does on a physical keyboard: the cursor, erase and page keys.
 * One of these repeated is movement; Enter, y, n or ^C repeated would flood the agent with answers. */
const HELD_KEYS: Record<string, true> = { Left: true, Right: true, Up: true, Down: true, BSpace: true, "C-w": true, DC: true, PageUp: true, PageDown: true };
/** How long a key must be held before it starts repeating: shorter stays a tap, so nothing moves unless you mean it to. */
export const HOLD_AFTER_MS = 450;
/** How often a held key sends itself once repeating. */
export const HOLD_EVERY_MS = 120;
/** Whether holding the quick key `key` should keep sending it. */
export function repeatsOnHold(key: string): boolean {
  return HELD_KEYS[key] === true;
}

/** Pixels of drag on the arrow pad that move the cursor one step. */
export const PAD_STEP_PX = 24;
/** The most steps one pointer move may send, so a fast flick cannot flood the pane. */
const PAD_MAX_STEPS = 6;
/** The arrow keys a drag of (dx, dy) pixels is worth, and the part of the drag left over: a partial step carries into the next move. */
export function padSteps(dx: number, dy: number, step = PAD_STEP_PX): { keys: string[]; rx: number; ry: number } {
  const nx = Math.max(-PAD_MAX_STEPS, Math.min(PAD_MAX_STEPS, Math.trunc(dx / step)));
  const ny = Math.max(-PAD_MAX_STEPS, Math.min(PAD_MAX_STEPS, Math.trunc(dy / step)));
  const keys = [...Array<string>(Math.abs(ny)).fill(ny < 0 ? "Up" : "Down"), ...Array<string>(Math.abs(nx)).fill(nx < 0 ? "Left" : "Right")];
  return { keys, rx: dx - nx * step, ry: dy - ny * step };
}

/** The key name to send for `key` with the armed modifiers; a modifier that does not fit the key (Ctrl on Tab) is dropped. */
export function withMods(key: string, mods: Mods): string {
  const letter = /^[a-zA-Z]$/.test(key);
  if (mods.ctrl && letter) return `C-${key.toLowerCase()}`;
  if (mods.alt && (letter || /^[0-9[\]]$/.test(key) || /^(Enter|Escape|Tab|Space|BSpace|Up|Down|Left|Right)$/.test(key))) return `M-${key}`;
  return key;
}
