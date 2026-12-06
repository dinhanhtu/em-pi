// Keys for a shell's terminal that a phone keyboard does not have. Unlike an agent pane's keys (agents.ts) these go to any pane
// the Terminal view can open, so the set is closed: named keys tmux knows, Ctrl-<letter>, and a handful of punctuation that sits
// behind the symbols page of most phone keyboards. Anything else is typed in the terminal itself.

import { keyBytes } from "./agents.ts";

const FKEY = /^F([1-9]|1[0-2])$/;
/** One character, sent as typed (never read by tmux as a key name). */
const SYMBOLS = new Set([..."~|/\\-_`$&*<>{}()[];:'\"=+%^#@!?,. "]);

export type TermKey = { named: string } | { literal: string };

export function termKey(body: { key?: unknown; text?: unknown } | null): TermKey | null {
  if (typeof body?.key === "string" && (keyBytes(body.key) !== null || FKEY.test(body.key))) return { named: body.key };
  if (typeof body?.text === "string" && SYMBOLS.has(body.text)) return { literal: body.text };
  return null;
}
