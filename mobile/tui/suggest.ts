// The next message the agent itself offers in its empty input box (the phone's ghost text, ghost.ts), which the text client shows
// under an open pane and sends with `s`: on a rex `rx:` pane there is no box of your own to copy it from, and retyping an offer the
// agent already worded is the one thing a person driving it from a terminal should not have to do.

import { splitReplyMode } from "../web/src/replyMode.ts";
import type { Pane } from "../web/src/types.ts";
import type { Api } from "./api.ts";

/**
 * The suggestion to offer, or null: the phone fills its box only for an idle agent, and the mode note a suggestion carries is the
 * pane's own, not something to send twice.
 */
export function paneSuggestion(p: Pane | undefined): string | null {
  if (!p || p.busy) return null;
  const body = splitReplyMode(p.ghost ?? "").body.trim();
  return body || null;
}

/** Sends it as it is (POST /api/panes/:id/send), as the phone's suggested-message button in the pane list does. */
export async function sendSuggestion(api: Api, paneId: string, text: string): Promise<string> {
  await api.post(`/api/panes/${encodeURIComponent(paneId)}/send`, { text });
  return `Sent: ${text}`;
}
/**
 * The row of the next pane after `from` (wrapping round to the top) that has a suggestion to send, or -1: with `s` it walks the list
 * pane by pane, the way the phone's *Suggested* chip does, without moving down past every pane that has nothing to offer.
 */
export function nextOffer(listed: Pane[], from: number): number {
  for (let step = 1; step <= listed.length; step++) {
    const i = (from + step) % listed.length;
    if (paneSuggestion(listed[i])) return i;
  }
  return -1;
}
