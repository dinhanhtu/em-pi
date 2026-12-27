// `u` on the Panes list: the cursor goes to the next agent pane that waits on you. Which panes count is the phone's own rule
// (otherWaitingNotice: an agent pane whose status is "attention"), so a shell prompt never does.
import type { Pane } from "../web/src/types.ts";

export const isWaiting = (p: Pane | undefined): boolean => !!p && p.agent !== null && p.status === "attention";

/** The row of the next waiting pane after `from`, wrapping round to the top, or -1. The pane under the cursor counts only when it is the only one. */
export function nextWaiting(listed: Pane[], from: number): number {
  for (let step = 1; step <= listed.length; step++) {
    const i = (from + step) % listed.length;
    if (isWaiting(listed[i])) return i;
  }
  return -1;
}
