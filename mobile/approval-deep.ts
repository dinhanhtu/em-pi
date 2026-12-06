// A confirmation box taller than the capture: omp wraps a long command to the pane's width, so on a phone-sized pane
// the box's title scrolls out of the lines the watcher reads and `parseApproval` finds no dialog. The footer and the
// Yes / No rows still sit at the bottom, which is enough to know something is waiting, and to read it from more lines.

import { type Approval, parseApproval } from "./approval.ts";

/** Lines read when a dialog's top is out of view: a long heredoc wrapped to 41 columns is a few hundred rows. */
export const DEEP_LINES = 400;
const MAX_BELOW = 8; // as in parseApproval: status lines under a live dialog

const cell = (line: string) => line.replace(/^\s*[│┃|]/, "").replace(/[│┃|]\s*$/, "").trim();
const label = (s: string) => s.replace(/^[^\p{L}\p{N}]+/u, "");

/** True when the bottom of the screen is a confirmation's Yes / No rows and footer, whether or not its title is in view. */
export function confirmCutOff(screen: string): boolean {
  const lines = screen.split("\n");
  const foot = lines.findLastIndex((l) => /navigate/i.test(l) && /cancel/i.test(l));
  if (foot < 0) return false;
  const below = lines.slice(foot + 1);
  const closed = below.findIndex((l) => /^\s*[╰└]/.test(l));
  if (closed < 0 || below.slice(closed + 1).filter((l) => l.trim()).length > MAX_BELOW) return false;
  const rows = lines.slice(0, foot).map(cell).filter(Boolean).slice(-2);
  return rows.length === 2 && /^yes\b/i.test(label(rows[0]!)) && /^no\b/i.test(label(rows[1]!));
}

/** The approval on `screen`; when only the tail of a confirmation is there, read it again from `deeper`. */
export async function approvalOf(screen: string, deeper: () => Promise<string>): Promise<Approval | null> {
  return parseApproval(screen) ?? (confirmCutOff(screen) ? parseApproval(await deeper()) : null);
}
