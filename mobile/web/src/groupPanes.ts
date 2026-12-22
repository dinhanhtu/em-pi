import { projectOf } from "./logic.ts";
import type { Pane } from "./types.ts";

export interface PaneGroup {
  /** The working folder the panes share. */
  key: string;
  title: string;
  panes: Pane[];
  /** How many of them are waiting on you. */
  waiting: number;
  /** How many of them are at work. */
  working: number;
  /** How many of them offer a suggested message to send in one tap (the card's own button). */
  suggested: number;
}

/** An idle agent pane whose box holds a suggested next message: the card's one-tap send. */
export const hasSuggestion = (p: { ghost?: string | null; busy?: boolean }): boolean => !!p.ghost && !p.busy;

/** The chip's words for the suggestions waiting in a project; empty when there are none. */
export const suggestedLabel = (g: PaneGroup): string => (g.suggested === 0 ? "" : g.suggested === 1 ? "a suggested message ready" : `${g.suggested} suggested messages ready`);

/** What a project chip's dot says: someone needs you, else something is working, else all idle. */
export const groupState = (g: PaneGroup): "attention" | "working" | "idle" => (g.waiting > 0 ? "attention" : g.working > 0 ? "working" : "idle");

const lastTwo = (cwd: string): string => cwd.split("/").filter(Boolean).slice(-2).join("/") || cwd;

/**
 * `panes`, already in list order, gathered by working folder. A group sits where its first pane was, so the order of the list
 * (pinned, needs you, most recent) still decides which project comes first. Two folders with the same last name are told apart
 * by their parent folder.
 */
export function groupPanes(panes: Pane[]): PaneGroup[] {
  const groups = new Map<string, PaneGroup>();
  for (const p of panes) {
    const g = groups.get(p.cwd) ?? { key: p.cwd, title: projectOf(p.cwd), panes: [], waiting: 0, working: 0, suggested: 0 };
    g.panes.push(p);
    if (hasSuggestion(p)) g.suggested++;
    if (p.status === "attention") g.waiting++;
    else if (p.status === "working") g.working++;
    groups.set(p.cwd, g);
  }
  const all = [...groups.values()];
  const count = new Map<string, number>();
  for (const g of all) count.set(g.title, (count.get(g.title) ?? 0) + 1);
  for (const g of all) if ((count.get(g.title) ?? 0) > 1) g.title = lastTwo(g.key);
  return all;
}

/**
 * `groups` in the order `held` named their folders; a folder not named there goes after them in its list order. The project
 * chips use it so a chip does not move under the thumb when a pane's state changes (a sent message turns its project to
 * working and the list order sends it to the back); the dots say who needs you.
 */
export function holdOrder(held: string[], groups: PaneGroup[]): PaneGroup[] {
  const at = new Map(held.map((key, i) => [key, i]));
  const rank = (g: PaneGroup): number => at.get(g.key) ?? held.length;
  return groups.map((g, i) => ({ g, i })).sort((a, b) => rank(a.g) - rank(b.g) || a.i - b.i).map(({ g }) => g);
}

/**
 * The next project after `current` (in `chips` order, wrapping round; from the first when none is picked) that has a suggested
 * message to send, never `current` itself. The log showed the walk chip by chip looking for these; one button takes it.
 */
export function nextSuggested(chips: PaneGroup[], current: string | null): PaneGroup | null {
  const at = chips.findIndex((g) => g.key === current);
  for (let step = 1; step <= chips.length; step++) {
    const g = chips[(at + step) % chips.length];
    if (g && g.key !== current && g.suggested > 0) return g;
  }
  return null;
}
