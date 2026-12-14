// Scrolling the live Terminal view: where it is, and jumping to its first or last line. A pane with tmux's own
// scrollback is driven through tmux; an agent in an nvim terminal has none (nvim is on the alternate screen), so
// its terminal buffer's window is driven through nvim instead.

import { terminalJump, terminalScroll } from "./nvim.ts";
import { resolve } from "./screen.ts";
import { leaveScrollback, scrollState, scrollToTop } from "./panes.ts";

export type ViewScroll = { scrolled: boolean; canTop: boolean };

/** `scrolled`: the view is away from the live end; `canTop`: there is more above what it shows. Null when there is no such pane. */
export async function viewScroll(paneId: string): Promise<ViewScroll | null> {
  const r = await resolve(paneId);
  if ("ok" in r) return null;
  if (r.target?.kind !== "nested") return scrollState(paneId);
  const at = await terminalScroll(r.target.socket, r.target.buf);
  return { scrolled: at ? !at.atEnd : false, canTop: at ? !at.atTop : false };
}

/** False when there is no such pane (or, for an nvim terminal, it is not shown). */
export async function viewJump(paneId: string, where: "top" | "bottom"): Promise<boolean> {
  const r = await resolve(paneId);
  if ("ok" in r) return false;
  if (r.target?.kind === "nested") return terminalJump(r.target.socket, r.target.buf, where);
  return where === "top" ? scrollToTop(paneId) : leaveScrollback(paneId);
}
