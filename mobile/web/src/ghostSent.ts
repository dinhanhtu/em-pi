import { splitReplyMode } from "./replyMode.ts";

// The suggestion each pane last had sent. A card's send button and the pane page both offer the agent's suggestion, and the
// agent keeps showing it for a moment after it is sent, so a pane opened right after would put the same words back in the box.
// It only counts for a while: the same words offered again later are a new suggestion.
export const GHOST_SENT_MS = 2 * 60_000;

const sent = new Map<string, { body: string; at: number }>();

const body = (text: string): string => splitReplyMode(text).body.trim();

export function markGhostSent(paneId: string, text: string, now = Date.now()): void {
  sent.set(paneId, { body: body(text), at: now });
}

export function ghostWasSent(paneId: string | undefined, text: string, now = Date.now()): boolean {
  const last = paneId === undefined ? undefined : sent.get(paneId);
  return last !== undefined && now - last.at < GHOST_SENT_MS && last.body === body(text);
}
