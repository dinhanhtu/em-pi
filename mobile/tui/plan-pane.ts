// Which pane one line of the Monitor's plan goes to, in the text client: the phone's "Pane" menu on a task's options
// (`POST /api/monitor/plan/line {index, paneId}`). A line's number then `@` opens the list; Enter picks the row.

import type { MonPane } from "../web/src/monitorLogic.ts";
import { clip } from "./term.ts";
import { selectRow, t } from "./theme.ts";
import { windowStart } from "./views.ts";
import { LINE_PATH } from "./monitor-plan.ts";

export interface LinePaneState {
  index: number;
  task: string;
  panes: MonPane[];
  current: string | null;
  /** Row 0 is "no pane yet"; the open panes follow. */
  sel: number;
}

export type LinePaneStep = "back" | { set: string | null } | { bad: string } | null;

/** Opens on the line's own pane, so Enter without moving changes nothing. */
export function startLinePane(index: number, task: string, panes: MonPane[], current: string | null): LinePaneState {
  const at = panes.findIndex((p) => p.paneId === current);
  return { index, task, panes, current, sel: at + 1 };
}

/** One key: moves, or names the pane to save; the caller sends it. A pane waiting on you is refused here as the server refuses it. */
export function linePaneKey(s: LinePaneState, k: string): LinePaneStep {
  if (k === "q" || k === "esc") return "back";
  if (k === "up" || k === "k") s.sel = Math.max(0, s.sel - 1);
  else if (k === "down" || k === "j") s.sel = Math.min(s.panes.length, s.sel + 1);
  else if (k === "enter") {
    const p = s.panes[s.sel - 1];
    if ((p?.paneId ?? null) === s.current) return { bad: `Line ${s.index + 1} goes to ${p?.name ?? "no pane"} already.` };
    if (p?.status === "attention") return { bad: `${p.name} is waiting for you: answer it first.` };
    return { set: p?.paneId ?? null };
  }
  return null;
}

export function linePaneLines(s: LinePaneState, rows: number, w: number): string[] {
  const head = `  ${t.accent(`Pane for line ${s.index + 1}`)}  ${t.muted(s.task)}`;
  const room = Math.max(1, rows - 1);
  const first = windowStart(s.sel, s.panes.length + 1, room, 1);
  const names = [t.soft("none yet"), ...s.panes.map((p) => `${p.status === "attention" ? t.muted(`${p.name} (waiting)`) : t.fg(p.name)} ${t.muted(p.folder)}`)];
  const list = names.slice(first, first + room).map((n, i) => selectRow(`${(first + i === 0 ? s.current === null : s.panes[first + i - 1]?.paneId === s.current) ? t.green("•") : " "} ${n}`, first + i === s.sel, w));
  return [head, ...list].map((r) => clip(r, w));
}

export const linePaneHint = "↑↓ choose · Enter send the task there · Esc back";

/** What a pick sends, and the words that say it was done. */
export const linePaneRequest = (s: LinePaneState, paneId: string | null): { path: string; body: unknown; done: string } => ({
  path: LINE_PATH,
  body: { index: s.index, paneId },
  done: paneId ? `Line ${s.index + 1} goes to ${s.panes.find((p) => p.paneId === paneId)?.name ?? "that pane"}.` : `Line ${s.index + 1} has no pane yet.`,
});
