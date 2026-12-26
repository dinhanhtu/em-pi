// The Tasks tab: the em task board as the phone's Tasks screen lists it, one status and one project (or all) at a time.
// Enter hands the task to an agent already open in the task's project, as the phone's Send to agent does; `s` sets the status (task-status.ts).

import { agentTargets, projectOf, taskPrompt } from "../web/src/logic.ts";
import type { Pane } from "../web/src/types.ts";
import type { Task } from "../web/src/types/task.ts";
import type { Api } from "./api.ts";
import { activityRows } from "./activity.ts";
import { cardWindow } from "./card-window.ts";
import { PALETTE, selectRow, t } from "./theme.ts";
import { windowStart } from "./views.ts";

export const TASK_STATUSES = ["todo", "in-progress", "blocked", "failed", "done", "all"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export interface TaskList {
  project: string;
  projects: string[];
  tasks: Task[];
  failed: string[];
}

export const tasksPath = (status: TaskStatus, project: string): string => `/api/em/tasks?status=${status}&project=${encodeURIComponent(project)}`;

/** The status a step away in the phone's chip order, wrapping. */
export const stepStatus = (s: TaskStatus, dir: 1 | -1): TaskStatus => TASK_STATUSES[(TASK_STATUSES.indexOf(s) + dir + TASK_STATUSES.length) % TASK_STATUSES.length]!;

/** The next project after `current`, with "all" first; the server's own answer is what is current, as a folder that vanished falls back to the first. */
export function nextProject(list: TaskList | null, current: string): string {
  const all = ["all", ...(list?.projects ?? [])];
  return all[(Math.max(0, all.indexOf(current)) + 1) % all.length]!;
}

const COLOR: Record<string, (s: string) => string> = { todo: t.cyan, "in-progress": t.orange, blocked: t.yellow, failed: t.red, done: t.green };
const projectOfTask = (task: Task, list: TaskList): string => task.project ?? list.project;

export function taskHead(list: TaskList | null, status: TaskStatus, project: string): string[] {
  const where = (list?.project ?? project) === "all" ? "all projects" : (list?.project ?? project) || "no project with a task board";
  return [`  ${t.accent("Tasks")}  ${t.fg(status)} ${t.muted("·")} ${t.fg(where)}${list?.failed.length ? t.muted(`  (could not read ${list.failed.join(", ")})`) : ""}`, ""];
}

export function taskLines(list: TaskList | null, sel: number, rows: number, w: number, panes: Pane[] = []): string[] {
  if (!list) return [t.muted("  Reading the task board…")];
  if (!list.tasks.length) return [t.muted("  No tasks with this status.")];
  const cards = list.tasks.map((k, i) => {
    const tag = list.project === "all" ? `${t.muted(projectOfTask(k, list))} ` : "";
    const status = (COLOR[k.status] ?? t.muted)(k.status === "in-progress" ? "▶" : "●");
    const row = selectRow(`${status} ${tag}${t.muted(k.task_id)}  ${t.fg(k.description.replace(/\s+/g, " ").trim())}`, i === sel, w, PALETTE.borderAccent);
    // Only the selected task: it is the one Enter would hand to that agent, and the strip says whether the agent is free.
    const target = i === sel ? taskTarget(panes, k, list) : undefined;
    return [row, ...(target ? activityRows(target, true, w) : [])];
  });
  return cardWindow(cards, sel, windowStart(sel, list.tasks.length, rows, 1), rows);
}

/** The agent to hand a task to: one already open in the task's own project, never another project's, idle ones first. */
export function taskTarget(panes: Pane[], task: Task, list: TaskList): Pane | undefined {
  const project = projectOfTask(task, list);
  return agentTargets(panes, project).find((p) => projectOf(p.cwd) === project);
}

export const taskAsk = (task: Task, p: Pane): string => `Send ${task.task_id} to ${p.agent} in ${projectOf(p.cwd)}${p.status === "working" ? " (working now)" : ""}? (y/n)`;

export async function sendTask(api: Api, task: Task, list: TaskList, p: Pane): Promise<boolean> {
  const r = await api.post(`/api/panes/${encodeURIComponent(p.paneId)}/send`, { text: taskPrompt(task, projectOfTask(task, list)) });
  return r.ok;
}
