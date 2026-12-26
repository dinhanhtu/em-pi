// The Monitor tab: the phone's "To settle today" list, then each project's load. Read-only; Enter on an issue that names a pane opens that pane.

import { worthShowing } from "../web/src/activityLogic.ts";
import { GATE_PANES } from "../web/src/gatePanes.ts";
import { paneTitle, sortPanes } from "../web/src/logic.ts";
import type { MonIssue, MonitorData } from "../web/src/monitorLogic.ts";
import type { Pane } from "../web/src/types.ts";
import { activityRows } from "./activity.ts";
import { clip } from "./term.ts";
import { windowStart } from "./views.ts";
import { PALETTE, selectRow, t } from "./theme.ts";

/** The headline the phone shows above the list, in the same order and words. */
export function monitorHead(d: MonitorData): string {
  const working = d.panes.filter((p) => p.status === "working").length;
  const waiting = d.panes.filter((p) => p.status === "attention").length;
  return `${d.panes.length} panes · ${working} working · ${waiting} waiting · ${d.issues.length} to settle · ${d.openTasks} open tasks`;
}

/** The issue under the cursor, if the list has one there. */
export const issueAt = (d: MonitorData | null, sel: number): MonIssue | undefined => d?.issues[sel];

export function monitorLines(d: MonitorData | null, sel: number, rows: number, w: number): string[] {
  if (!d) return [t.muted("  Reading the monitor…")];
  const head = [`  ${t.fg(monitorHead(d))}`, ...(d.failedBoards.length ? [t.muted(`  Could not read the boards of ${d.failedBoards.join(", ")}.`)] : []), "", `${t.accent("To settle today")}`];
  if (!d.issues.length) return [...head, t.muted("  Nothing needs you.")];
  const room = Math.max(1, rows - head.length);
  const first = windowStart(sel, d.issues.length, room, 1);
  const out = d.issues.slice(first, first + room).map((i, n) => {
    const on = first + n === sel;
    return selectRow(`${i.level === "high" ? t.red("●") : t.orange("●")} ${t.fg(i.text.replace(/\s+/g, " "))}${i.paneId ? "" : t.muted("  (no pane)")}`, on, w, i.level === "high" ? PALETTE.red : undefined);
  });
  return [...head, ...out];
}

/** The strips of a project's agents that have something to show, needs-you first; the monitor knows a pane by id, not by folder name. */
function projectStrips(d: MonitorData, project: string, panes: readonly Pane[], w: number): string[] {
  const ids = new Set(d.panes.filter((p) => p.folder === project).map((p) => p.paneId));
  const live = sortPanes(panes.filter((p) => ids.has(p.paneId) && (worthShowing(p.activity ?? [], p.busy && !!p.tool) || (p.jobs?.length ?? 0) > 0)));
  const out = live.slice(0, GATE_PANES).flatMap((p) => [clip(`    ${t.cyan(`@${paneTitle(p)}`)}`, w), ...activityRows({ ...p, subs: [] }, false, w)]);
  if (live.length > GATE_PANES) out.push(clip(`    ${t.muted(`+${live.length - GATE_PANES} more agent${live.length - GATE_PANES === 1 ? "" : "s"}`)}`, w));
  return out;
}

/** One line per project under the issues, as a pane count and the open work, then the strips of its busy agents. */
export function projectLines(d: MonitorData | null, panes: readonly Pane[] = [], w = 80): string[] {
  if (!d || !d.projects.length) return [];
  const rows = d.projects.flatMap((p) => {
    const b = p.tasks;
    const open = b ? b.todo + b.inProgress + b.blocked + b.failed : 0;
    const count = p.panes === 0 ? "no pane" : `${p.working} working, ${p.waiting} waiting, ${p.idle} idle`;
    return [`  ${t.bold(p.project)}  ${t.muted(`${count}${b ? ` · ${open === 0 ? "no open tasks" : `${b.inProgress} in progress, ${b.todo} to do`}` : ""}`)}`, ...projectStrips(d, p.project, panes, w)];
  });
  return ["", t.accent("Projects"), ...rows];
}
