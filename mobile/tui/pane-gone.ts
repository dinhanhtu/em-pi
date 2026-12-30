// An open pane whose block ended under the person: an agent that exits closes its rex block (`rx:`) and a tmux pane goes with its
// window. The screen read then fails for good, so the phone swaps the pane for "This pane has closed" and the way back
// (PaneView.tsx); here the list opens instead, since every other key in the pane can only fail too.

import { badPaneId, paneGone } from "../web/src/logic.ts";

/** What to tell the person when a pane's screen read failed with `error` for good; null for any other failure, which the caller shows as it is. */
export function goneNote(error: string): string | null {
  if (paneGone(error)) return "This pane has closed: its agent or terminal ended, or tmux restarted.";
  if (badPaneId(error)) return "That pane's address is not one this dashboard uses, so no pane can answer it.";
  return null;
}
