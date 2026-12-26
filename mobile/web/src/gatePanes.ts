import { worthShowing } from "./activityLogic.ts";
import { projectOf, sortPanes } from "./logic.ts";
import type { Pane } from "./types.ts";

export const GATE_PANES = 2; // more would push the question itself off a phone screen

const inFolder = (cwd: string, folder: string): boolean => {
  const root = folder.replace(/\/+$/, "");
  return cwd === root || cwd.startsWith(`${root}/`);
};

function livePanes(panes: readonly Pane[], inside: (p: Pane) => boolean): { shown: Pane[]; more: number } {
  const live = sortPanes(panes.filter((p) => p.agent !== null && inside(p) && (worthShowing(p.activity ?? [], p.busy && !!p.tool) || (p.jobs?.length ?? 0) > 0)));
  return { shown: live.slice(0, GATE_PANES), more: Math.max(0, live.length - GATE_PANES) };
}

/** The agents working in a routine's project folder that have something to show, needs-you first; `more` counts the ones cut. "~" has no path here, so it matches none. */
export function gatePanes(panes: readonly Pane[], folder: string | null): { shown: Pane[]; more: number } {
  if (!folder?.startsWith("/")) return { shown: [], more: 0 };
  return livePanes(panes, (p) => inFolder(p.cwd, folder));
}

/** Every agent that has something to show, wherever it runs. */
export const busyPanes = (panes: readonly Pane[]): { shown: Pane[]; more: number } => livePanes(panes, () => true);

/** The same for a project known only by name, as the stats rank it: the folder a pane runs in ends with that name. */
export const projectPanes = (panes: readonly Pane[], name: string): { shown: Pane[]; more: number } => livePanes(panes, (p) => projectOf(p.cwd) === name);
