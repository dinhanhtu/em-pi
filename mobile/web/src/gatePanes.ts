import { worthShowing } from "./activityLogic.ts";
import { sortPanes } from "./logic.ts";
import type { Pane } from "./types.ts";

export const GATE_PANES = 2; // more would push the question itself off a phone screen

const inFolder = (cwd: string, folder: string): boolean => {
  const root = folder.replace(/\/+$/, "");
  return cwd === root || cwd.startsWith(`${root}/`);
};

/** The agents working in a routine's project folder that have something to show, needs-you first; `more` counts the ones cut. "~" has no path here, so it matches none. */
export function gatePanes(panes: readonly Pane[], folder: string | null): { shown: Pane[]; more: number } {
  if (!folder?.startsWith("/")) return { shown: [], more: 0 };
  const live = sortPanes(panes.filter((p) => p.agent !== null && inFolder(p.cwd, folder) && (worthShowing(p.activity ?? [], p.busy && !!p.tool) || (p.jobs?.length ?? 0) > 0)));
  return { shown: live.slice(0, GATE_PANES), more: Math.max(0, live.length - GATE_PANES) };
}
