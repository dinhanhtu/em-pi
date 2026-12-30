// The answer style in the text client, as the phone's chip in the message box (ReplyModeMini): Ctrl-O in a pane's message box steps through
// Explain, Chat and Routine, and what is sent from that box then carries the same one-line note (`withReplyMode`) the phone puts in front.
// The phone starts on Chat and tags every message; here a pane is untagged until a style is chosen, so a person who never presses Ctrl-O
// sends exactly what they typed. The choice is kept for the pane while the client runs: the phone's copy lives in the browser's storage.

import { REPLY_MODES, REPLY_MODE_HINT, REPLY_MODE_LABEL, replyModeChip, withReplyMode, type ReplyMode } from "../web/src/replyMode.ts";

export const REPLY_MODE_KEY = "ctrl-o";

/** The style after `now`: none, then each of the phone's three in turn, then none again. */
export function nextMode(now: ReplyMode | undefined): ReplyMode | undefined {
  if (!now) return REPLY_MODES[0];
  return REPLY_MODES[REPLY_MODES.indexOf(now) + 1];
}

/** What the message box's hint line starts with: the chosen style, or the key that chooses one. */
export const modeChip = (mode: ReplyMode | undefined): string => (mode ? `${replyModeChip(mode)} (^O) \u00b7 ` : "^O style \u00b7 ");

/** The line shown after Ctrl-O, saying what the new choice does. */
export const modeSaid = (mode: ReplyMode | undefined): string => (mode ? `Answer style: ${REPLY_MODE_LABEL[mode]}. ${REPLY_MODE_HINT[mode]}` : "Answer style: none. Messages go as you type them.");

/** `text` as it is sent from the pane's box: with the style's note in front, or untouched when no style is chosen. */
export const sentText = (text: string, mode: ReplyMode | undefined): string => (mode ? withReplyMode(text, mode) : text);
