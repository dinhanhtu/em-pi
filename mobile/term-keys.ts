// Keys, and one command line, for a shell's terminal that a phone keyboard does not have. Unlike an agent pane's keys (agents.ts) these go to any pane
// the Terminal view can open, so the set is closed: named keys tmux knows, Ctrl-<letter>, and a handful of punctuation that sits
// behind the symbols page of most phone keyboards. Anything else is typed in the terminal itself.

import { MAX_LINE_CHARS, keyBytes } from "./agents.ts";

const FKEY = /^F([1-9]|1[0-2])$/;
/** One character, sent as typed (never read by tmux as a key name). */
const SYMBOLS = new Set([..."~|/\\-_`$&*<>{}()[];:'\"=+%^#@!?,. "]);

export type TermKey = { named: string } | { literal: string } | { line: string } | { draft: string };

/** A shell command: one line, no control characters (a Ctrl key is a key, and a newline would run the rest unseen). */
const COMMAND = /^[^\x00-\x1f\x7f]+$/;

export function termKey(body: { key?: unknown; text?: unknown; line?: unknown; draft?: unknown } | null): TermKey | null {
  // A draft is typed without Enter, to be read and edited in the terminal before it runs.
  if (typeof body?.draft === "string") return body.draft.trim() && body.draft.length <= MAX_LINE_CHARS && COMMAND.test(body.draft) ? { draft: body.draft } : null;
  if (typeof body?.line === "string") return body.line.trim() && body.line.length <= MAX_LINE_CHARS && COMMAND.test(body.line) ? { line: body.line } : null;
  if (typeof body?.key === "string" && (keyBytes(body.key) !== null || FKEY.test(body.key))) return { named: body.key };
  if (typeof body?.text === "string" && SYMBOLS.has(body.text)) return { literal: body.text };
  return null;
}
