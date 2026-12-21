// The message box at the foot of a pane or transcript: a long message wraps onto more rows instead of being cut off at
// the screen's edge, and when it outgrows MAX_ROWS the newest rows stay in view, since the cursor is at the end.

import { wrap } from "./term.ts";

export const MAX_ROWS = 5;

/** `text` wrapped to `w` columns after a prefix of `lead` columns; every row after the first is indented to line up. */
export function wrapped(text: string, lead: number, w: number): string[] {
  return wrap(text, Math.max(8, w - lead - 1));
}

/** The rows of what is being typed: `›` on the first, the cursor after the last. Plain text, the caller paints it. */
export function inputRows(text: string, w: number): string[] {
  const rows = wrapped(text, 2, w);
  const shown = rows.slice(-MAX_ROWS);
  return shown.map((r, i) => `${i === 0 && shown.length === rows.length ? "›" : i === 0 ? "…" : " "} ${r}`);
}
