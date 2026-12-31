// Keys mode in an open pane: the cursor, erase and page keys a terminal sends become the key names the server's
// /api/panes/:id/key takes (agents.ts keyBytes), so a rex `rx:` pane's pickers and input line can be driven without tmux.

import type { Api } from "./api.ts";
import { SYMBOLS } from "../term-keys.ts";
import { keyRoute } from "./shell-pane.ts";

const NAMED: Record<string, string> = {
  up: "Up", down: "Down", left: "Left", right: "Right", pgup: "PageUp", pgdn: "PageDown", home: "Home", end: "End",
  enter: "Enter", esc: "Escape", tab: "Tab", "shift-tab": "BTab", backspace: "BSpace", " ": "Space",
};
/** Characters the server takes as themselves; every other one can only be sent as a message, which ends in Enter. */
const LETTERS = new Set(["y", "n", "x", "[", "]"]);

/** What leaving keys mode takes: Esc is a key to forward, so it cannot also be the way out. */
export const KEYS_EXIT = "ctrl-g";

/** The server key name for a key the terminal sent, or null when keys mode cannot forward it. */
export function paneKeyName(k: string): string | null {
  if (Object.hasOwn(NAMED, k)) return NAMED[k]!;
  if (/^ctrl-[a-z]$/.test(k)) return `C-${k.slice(5)}`;
  return LETTERS.has(k) ? k : null;
}

/** What keys mode sends for `k`: a key name, or (at a shell prompt only) a punctuation mark typed as itself, as the phone's symbol keys do. */
export function paneKeyBody(k: string, shell: boolean): { key: string } | { text: string } | null {
  const key = paneKeyName(k);
  if (key !== null) return { key };
  return shell && SYMBOLS.has(k) ? { text: k } : null;
}

export const keysHint = "keys go to the pane: ↑↓←→ Space x ⌫ Enter Esc Tab ^U ^W · type words with i · Ctrl-G back";

export const keysRefusal = "Only keys go to the pane here; press Ctrl-G, then i to type a message.";

/** `shell`: the pane is at a shell prompt, whose keys the server takes on the terminal route (shell-pane.ts). */
export async function pressKey(api: Api, paneId: string, body: { key: string } | { text: string }, shell = false): Promise<void> {
  await api.post(keyRoute(paneId, shell), body);
}
