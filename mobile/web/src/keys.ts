// Ctrl and Alt on the quick keys: tap one, then the key (or a letter typed in the message box) it applies to.

export interface Mods {
  ctrl: boolean;
  alt: boolean;
}
export const NO_MODS: Mods = { ctrl: false, alt: false };

/** The key name to send for `key` with the armed modifiers; a modifier that does not fit the key (Ctrl on Tab) is dropped. */
export function withMods(key: string, mods: Mods): string {
  const letter = /^[a-zA-Z]$/.test(key);
  if (mods.ctrl && letter) return `C-${key.toLowerCase()}`;
  if (mods.alt && (letter || /^[0-9[\]]$/.test(key) || /^(Enter|Escape|Tab|BSpace|Up|Down|Left|Right)$/.test(key))) return `M-${key}`;
  return key;
}
