// Ctrl and Alt on the quick keys: tap one, then the key (or a letter typed in the message box) it applies to.

export interface Mods {
  ctrl: boolean;
  alt: boolean;
}
export const NO_MODS: Mods = { ctrl: false, alt: false };

/** A key held on screen keeps sending itself, as it does on a physical keyboard: the cursor, erase and page keys.
 * One of these repeated is movement; Enter, y, n or ^C repeated would flood the agent with answers. */
const HELD_KEYS: Record<string, true> = { Left: true, Right: true, Up: true, Down: true, BSpace: true, DC: true, PageUp: true, PageDown: true };
/** How long a key must be held before it starts repeating: shorter stays a tap, so nothing moves unless you mean it to. */
export const HOLD_AFTER_MS = 450;
/** How often a held key sends itself once repeating. */
export const HOLD_EVERY_MS = 120;
/** Whether holding the quick key `key` should keep sending it. */
export function repeatsOnHold(key: string): boolean {
  return HELD_KEYS[key] === true;
}

/** The key name to send for `key` with the armed modifiers; a modifier that does not fit the key (Ctrl on Tab) is dropped. */
export function withMods(key: string, mods: Mods): string {
  const letter = /^[a-zA-Z]$/.test(key);
  if (mods.ctrl && letter) return `C-${key.toLowerCase()}`;
  if (mods.alt && (letter || /^[0-9[\]]$/.test(key) || /^(Enter|Escape|Tab|BSpace|Up|Down|Left|Right)$/.test(key))) return `M-${key}`;
  return key;
}
