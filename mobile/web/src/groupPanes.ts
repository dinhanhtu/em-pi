import { projectOf } from "./logic.ts";
import type { Pane } from "./types.ts";

export interface PaneGroup {
  /** The working folder the panes share. */
  key: string;
  title: string;
  panes: Pane[];
  /** How many of them are waiting on you. */
  waiting: number;
}

const lastTwo = (cwd: string): string => cwd.split("/").filter(Boolean).slice(-2).join("/") || cwd;

/**
 * `panes`, already in list order, gathered by working folder. A group sits where its first pane was, so the order of the list
 * (pinned, needs you, most recent) still decides which project comes first. Two folders with the same last name are told apart
 * by their parent folder.
 */
export function groupPanes(panes: Pane[]): PaneGroup[] {
  const groups = new Map<string, PaneGroup>();
  for (const p of panes) {
    const g = groups.get(p.cwd) ?? { key: p.cwd, title: projectOf(p.cwd), panes: [], waiting: 0 };
    g.panes.push(p);
    if (p.status === "attention") g.waiting++;
    groups.set(p.cwd, g);
  }
  const all = [...groups.values()];
  const count = new Map<string, number>();
  for (const g of all) count.set(g.title, (count.get(g.title) ?? 0) + 1);
  for (const g of all) if ((count.get(g.title) ?? 0) > 1) g.title = lastTwo(g.key);
  return all;
}
