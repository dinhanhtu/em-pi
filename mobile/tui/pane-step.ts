import type { Pane } from "../web/src/types.ts";

/**
 * The listed pane `dir` places from the open one, wrapping at the ends, so an open pane can step along the list the way the
 * phone's Next and Previous pane buttons do instead of going back to the list for every pane. -1 when there is no other pane.
 */
export function stepPane(listed: Pane[], fromId: string, dir: 1 | -1): number {
  const at = listed.findIndex((p) => p.paneId === fromId);
  if (at < 0 || listed.length < 2) return -1;
  return (at + dir + listed.length) % listed.length;
}
