// The phone's "Show N shell panes" button under an empty pane search. A rex `rx:` block left at a shell prompt (a project just
// opened, no agent started yet) is not an agent pane, so the Agents list hides it and a search for its name found nothing.

import { searchPanes } from "../web/src/logic.ts";
import type { Pane } from "../web/src/types.ts";
import type { Narrow } from "./pane-narrow.ts";

/** How many hidden panes the search matches, counted only where the phone offers them: no chip or project narrows the list and the Agents list found none. */
export function shellHits(panes: Pane[], showAll: boolean, query: string, project: string | null, narrow: Narrow | null, listed: number): number {
  if (showAll || narrow !== null || project !== null || listed > 0 || !query.trim()) return 0;
  return searchPanes(panes, query).length;
}

/** The line under "No matching panes."; `a` is the key that shows them. */
export const shellHitsNote = (n: number): string => `  ${n} shell ${n === 1 ? "pane matches" : "panes match"}: press a to show ${n === 1 ? "it" : "them"}.`;
