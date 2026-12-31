// The phone's chips above the pane list that narrow it to the panes that need you, that have a suggested message ready, or that run on
// the Alibaba Token Plan, as one `f` that walks them. The phone's own tests of a pane decide who belongs, and a chip shows only while
// some pane would match (or while it is on), so the ring never stops on an empty list the person did not choose.

import { hasSuggestion } from "../web/src/groupPanes.ts";
import { ALIBABA } from "../web/src/modelLogic.ts";
import type { Pane } from "../web/src/types.ts";

export type Narrow = "needs" | "suggested" | "alibaba";

const RING: Narrow[] = ["needs", "suggested", "alibaba"];

const WORDS: Record<Narrow, string> = { needs: "Needs you", suggested: "Suggested", alibaba: "Alibaba" };

const matches: Record<Narrow, (p: Pane) => boolean> = {
  needs: (p) => p.status === "attention",
  suggested: hasSuggestion,
  alibaba: (p) => p.context?.provider === ALIBABA,
};

/** The panes the chip keeps; all of them when none is on. */
export const narrowPanes = (panes: Pane[], on: Narrow | null): Pane[] => (on === null ? panes : panes.filter(matches[on]));

/** What `f` moves to: the next chip that has panes (or is on), and after the last one, none. */
export function stepNarrow(panes: Pane[], on: Narrow | null): Narrow | null {
  const ring = RING.filter((n) => n === on || panes.some(matches[n]));
  const at = on === null ? -1 : ring.indexOf(on);
  return ring[at + 1] ?? null;
}

/** The footer's words for the chip that is on, with how many panes match before the project and search narrow further; empty when none is. */
export const narrowNote = (panes: Pane[], on: Narrow | null): string => (on === null ? "" : `${WORDS[on]} · ${panes.filter(matches[on]).length}`);

/** The empty list's words when a chip is on, as the phone says them. */
export const narrowEmpty = (on: Narrow): string =>
  on === "needs" ? "Nothing needs you right now." : on === "suggested" ? "No pane has a suggested message ready." : "No pane is on the Alibaba Token Plan.";
