// Vim-style helpers for the text client: `jk` chord to leave insert mode, and visual line selection + copy (`y`).

const SGR = /\x1b\[[0-9;]*m/g;

export { JK_WINDOW_MS } from "./line-state.ts";
export { copyToClipboard, osc52 } from "./clipboard.ts";

export interface VisualSel {
  anchor: number;
  cursor: number;
}

export function stripAnsi(s: string): string {
  return s.replace(SGR, "");
}

export function selectedRange(sel: VisualSel): [number, number] {
  return sel.anchor <= sel.cursor ? [sel.anchor, sel.cursor] : [sel.cursor, sel.anchor];
}

export function selectedText(lines: string[], sel: VisualSel): string {
  const [start, end] = selectedRange(sel);
  return lines
    .slice(start, end + 1)
    .map(stripAnsi)
    .join("\n");
}

/** Moves the visual cursor while clamping to valid line indices. */
export function moveVisual(sel: VisualSel, k: string, lineCount: number, page: number): boolean {
  if (lineCount <= 0) return false;
  const max = lineCount - 1;
  if (k === "up" || k === "k") sel.cursor = Math.max(0, sel.cursor - 1);
  else if (k === "down" || k === "j") sel.cursor = Math.min(max, sel.cursor + 1);
  else if (k === "pgup") sel.cursor = Math.max(0, sel.cursor - page);
  else if (k === "pgdn") sel.cursor = Math.min(max, sel.cursor + page);
  else if (k === "g") sel.cursor = 0;
  else if (k === "G") sel.cursor = max;
  else return false;
  return true;
}

export const visualHint = "VISUAL: ↑↓/jk select · g/G ends · y copy · Esc cancel";
