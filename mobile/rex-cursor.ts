// rex's CLI has no cursor query, but `block call format` with extra_cursor ends its vt stream with a cursor-position
// sequence. The row is turned into an index into rexCapture's text, which is what tells an input box's ghost text from a draft.

import { blankRow, vtToSgr } from "./rex-vt.ts";
import { inSession } from "./rex-session.ts";
import { blockOf, realRun, rowsOf, type Run } from "./rex.ts";

const CURSOR_TAIL = /\x1b\[(\d+);(\d+)H\s*$/;

/**
 * The cursor as the visible-screen coordinates tmux reports (0-based), given the vt stream (scrollback then `rows` screen rows).
 * rexCapture drops trailing blank rows before it keeps the last `rows`, so its first line is not always the screen's first row.
 */
export function cursorFromVt(vt: string, rows: number): { x: number; y: number } | null {
  const tail = CURSOR_TAIL.exec(vt);
  if (!tail) return null;
  const lines = vtToSgr(vt.slice(0, tail.index)).split("\n");
  const screenTop = Math.max(0, lines.length - rows);
  while (lines.length && blankRow(lines[lines.length - 1]!)) lines.pop();
  const windowTop = Math.max(0, lines.length - rows);
  return { x: Number(tail[2]) - 1, y: screenTop + Number(tail[1]) - 1 - windowTop };
}

export async function rexCursorOf(paneId: string, run: Run = realRun): Promise<{ x: number; y: number } | null> {
  const short = blockOf(paneId);
  const out = await run(inSession(short, ["block", "call", "-b", short, "format", JSON.stringify({ format: "vt", extra_cursor: true })]));
  if (out === null) return null;
  try {
    const content = (JSON.parse(out) as { content?: unknown }).content;
    return typeof content === "string" ? cursorFromVt(content, await rowsOf(run, short)) : null;
  } catch {
    return null;
  }
}
