import { groupPanes, type PaneGroup } from "../web/src/groupPanes.ts";
import { filterPanes, sortPanes } from "../web/src/logic.ts";
import type { Pane } from "../web/src/types.ts";

/**
 * The projects the Panes list can narrow to, one per working folder, as the phone's project chips: the same grouping and
 * titles. Sorted by name rather than by list order, so `[` and `]` keep walking the same row while a pane's state changes.
 */
export function projectChips(panes: Pane[], showAll: boolean): PaneGroup[] {
  return groupPanes(sortPanes(filterPanes(panes, showAll))).sort((a, b) => a.title.localeCompare(b.title) || a.key.localeCompare(b.key));
}

/** The panes of one folder; all of them when none is picked or its panes are gone, as the phone's chip row falls back to All projects. */
export const inProject = (panes: Pane[], key: string | null): Pane[] => (key !== null && panes.some((p) => p.cwd === key) ? panes.filter((p) => p.cwd === key) : panes);

/** The project `dir` places from the current one; All projects is one more stop in the ring, so a walk ends back at the whole list. */
export function stepProject(chips: PaneGroup[], current: string | null, dir: 1 | -1): string | null {
  const stops = chips.length + 1;
  const at = chips.findIndex((g) => g.key === current) + 1;
  const to = (at + dir + stops) % stops;
  return to === 0 ? null : chips[to - 1]!.key;
}

/** The footer's words for the project the list is limited to; empty when it shows them all. */
export function projectNote(chips: PaneGroup[], key: string | null): string {
  const at = chips.findIndex((g) => g.key === key);
  return at < 0 ? "" : `Project: ${chips[at]!.title} (${at + 1} of ${chips.length})`;
}
