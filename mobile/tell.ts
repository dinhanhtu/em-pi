// "tell raspberry to run the tests": which agent pane the person means and what the message for it is, worked out from their
// words alone (no model), so a typed command forwards at once and with the exact words. Only an agent pane whose name (or
// project folder) the words open with can be aimed at, so "tell me why" or "ask the user" is never taken for a command.

import { MAX_LINE_CHARS } from "./agents.ts";
import { squash, words } from "./steward-desk.ts";
import { VERB } from "./tell-verb.ts";

export interface TellPane {
  paneId: string;
  name: string;
  folder: string;
}

export type Tell =
  | { kind: "none" }
  /** The command names the pane it was typed in: nothing to forward. */
  | { kind: "self" }
  | { kind: "ambiguous"; names: string[] }
  | { kind: "match"; pane: TellPane; text: string };

const MAX_NAME_WORDS = 3;
const CONNECTOR = /^(?:(?:agent|pane|project|session)\s+)?(?:[:,\u2013-]\s*|(?:to|that|about)(?:\s+|$))?/i;

const nameMatches = (said: string, wordCount: number, pane: TellPane, loose: boolean): boolean => {
  const key = squash(said);
  if (key.length < 3) return false;
  return [pane.name, pane.folder].some((n) => squash(n) === key || (loose && wordCount === 1 && key.length >= 4 && words(n).includes(key)));
};

/**
 * The pane a command names and the message after its name; `from` is the pane the words were typed in, if any. A loose match
 * also takes one word of a longer name ("koufu" for "koufu-v1"); the exact one is for what would start something new.
 */
export function resolveTell(text: string, panes: readonly TellPane[], from?: string, loose = true): Tell {
  const lead = VERB.exec(text);
  if (!lead) return { kind: "none" };
  const rest = text.slice(lead[0].length);
  const tokens = [...rest.matchAll(/\S+/g)];
  for (let n = Math.min(MAX_NAME_WORDS, tokens.length); n >= 1; n--) {
    const said = tokens.slice(0, n).map((t) => t[0]).join(" ");
    const hit = panes.filter((p) => nameMatches(said, n, p, loose));
    if (hit.length === 0) continue;
    const last = tokens[n - 1]!;
    const message = rest.slice(last.index! + last[0].length).trim().replace(CONNECTOR, "").trim().slice(0, MAX_LINE_CHARS);
    if (!message) return { kind: "none" };
    if (hit.length > 1) return { kind: "ambiguous", names: hit.map((p) => p.name) };
    return hit[0]!.paneId === from ? { kind: "self" } : { kind: "match", pane: hit[0]!, text: message };
  }
  return { kind: "none" };
}
