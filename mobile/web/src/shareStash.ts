// A share from another app waits here between the "send to which pane" page and that pane's message box.

import type { Shared } from "./android.ts";

let pending: Shared | null = null;

export const stashShare = (s: Shared): void => {
  pending = s;
};

/** The stashed share, once: the message box that takes it also clears it. */
export function takeShare(): Shared | null {
  const s = pending;
  pending = null;
  return s;
}
