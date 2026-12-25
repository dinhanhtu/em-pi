// How the agent returns its output, chosen per pane. The three modes are defined in AGENTS.md (Output Mode); the app only names one
// in the message, because the agent has no setting the app can reach. The tag also carries the gist, in case the project has no AGENTS.md.

export const REPLY_MODES = ["explain", "chat", "routine"] as const;
export type ReplyMode = (typeof REPLY_MODES)[number];

/** What an agent does with no tag, as AGENTS.md says. */
export const DEFAULT_REPLY_MODE: ReplyMode = "chat";

export const REPLY_MODE_LABEL: Record<ReplyMode, string> = { explain: "Explain", chat: "Chat", routine: "Routine" };

/** The glyph each mode wears as a chip, in the phone's list and in omp's status line and transcript. */
export const REPLY_MODE_GLYPH: Record<ReplyMode, string> = { explain: "◆", chat: "●", routine: "▲" };

export const REPLY_MODE_HINT: Record<ReplyMode, string> = {
  explain: "Full answers in English: sections, lists, reasons, the checks run.",
  chat: "Short plain replies in English, under 100 words.",
  routine: "No chat; one final report in English. Says why if it needs you.",
};

/** One line, put before the message. */
const NOTE: Record<ReplyMode, string> = {
  explain: "[mode: explain, answer in English]",
  chat: "[mode: chat, under 100 words, answer in English]",
  routine: "[mode: routine, no text until the final report; say why only if you need me; answer in English]",
};

export const replyModeKey = (paneId: string): string => `reply-mode:${paneId}`;

/**
 * `text` as it goes to the agent in `mode`. A slash or bang command goes untouched, as does an empty message, because a note in
 * front would turn the command into plain words.
 */
export function withReplyMode(text: string, mode: ReplyMode): string {
  const note = NOTE[mode];
  // A message recalled from the history (Recent, ghost) already carries the note it was sent with; the chosen mode replaces it.
  const body = splitReplyMode(text.trim()).body.trim();
  if (!body || /^[/!]/.test(body)) return text;
  return `${note} ${body}`;
}

// The agent's own suggested next message copies the habit of earlier messages and can end on the note's words ("…, under 100 words").
const NOTE_WORDS_AT_END = /(?:[,;]?\s*(?:under \d+ words|answer in English))+\.?\s*$/i;

/** A suggestion without the note's words it ends on: they were never the person's, and the mode note already says them. */
export const withoutNoteWords = (suggestion: string): string => suggestion.replace(NOTE_WORDS_AT_END, "");

// An attached send puts its `@path` refs in front of the note (`Composer`, `lineOf`), so the note may sit behind them.
const NOTE_AT_START = /^((?:@\S+[ \n]*)*)\[mode: (explain|chat|routine)[^\]]*\][ \n]*/;

/** What omp's input hook leaves of the note in the transcript: the chip's own glyph and label, as the status line shows it. */
export const replyModeChip = (mode: ReplyMode): string => `${REPLY_MODE_GLYPH[mode]} ${REPLY_MODE_LABEL[mode]}`;
const CHIP_AT_START = new RegExp(`^(${REPLY_MODES.map((m) => replyModeChip(m)).join("|")})(?=\\s)\\s*`);

/**
 * A sent message split into the note `withReplyMode` put in front (or the chip omp's input hook swapped for it) and what the
 * person wrote, so a list can show the note as a chip.
 */
export function splitReplyMode(text: string): { mode: ReplyMode | null; body: string } {
  const m = NOTE_AT_START.exec(text);
  if (m) return { mode: m[2] as ReplyMode, body: m[1] + text.slice(m[0].length) };
  const c = CHIP_AT_START.exec(text);
  return c ? { mode: REPLY_MODES.find((x) => replyModeChip(x) === c[1])!, body: text.slice(c[0].length) } : { mode: null, body: text };
}
