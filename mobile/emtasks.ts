// em task lists via the CLI: the em HTTP server is not always running, the CLI always reads the same lifecycle.db.
// Every project folder under ~/Develop (or EM_PI_PROJECTS_DIR) that has a task board can be listed, or all at once.

import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { isProjectName, projectsRoot } from "./projects.ts";

export interface EmTask {
  task_id: string;
  feature_slug: string;
  description: string;
  status: string;
  phase: string | null;
  project?: string; // set when several projects are listed together
}

export const STATUSES = ["todo", "in-progress", "done", "blocked", "failed", "all"] as const;

// The CLI prints tracing log lines before the JSON array; the array is the
// first line that starts with `[`.
export function parseTasks(stdout: string): EmTask[] {
  const at = stdout.search(/^\[/m);
  if (at < 0) throw new Error("em printed no JSON task list");
  const rows = JSON.parse(stdout.slice(at)) as unknown;
  if (!Array.isArray(rows)) throw new Error("em task list is not an array");
  return rows.map((r: Record<string, unknown>) => ({
    task_id: String(r.task_id ?? ""),
    feature_slug: String(r.feature_slug ?? ""),
    description: String(r.description ?? ""),
    status: String(r.status ?? ""),
    phase: r.phase == null ? null : String(r.phase),
  }));
}

/** The task board `em tasks` reads; `em tasks` also creates one when missing, so only folders that already have one are offered. */
const BOARD = join(".em-sdd", "data", "lifecycle.db");

/** The project folders that have a task board, em first. */
export function taskProjects(root: string = projectsRoot()): string[] {
  const has = (name: string): boolean => {
    try {
      return statSync(join(root, name, BOARD)).size > 0;
    } catch {
      return false;
    }
  };
  let names: string[];
  try {
    names = readdirSync(root);
  } catch {
    return [];
  }
  return names.filter((n) => isProjectName(n) && has(n)).sort((a, b) => (a === "em" ? -1 : b === "em" ? 1 : a.localeCompare(b)));
}

export async function listEmTasks(status: string, project: string, env: Record<string, string | undefined> = process.env): Promise<EmTask[]> {
  if (!(STATUSES as readonly string[]).includes(status)) throw new Error(`Unknown status: ${status}`);
  const root = join(projectsRoot(), project);
  const proc = Bun.spawn([env.EM_BIN ?? "em", "tasks", "--json", "--status", status, "--root", root], {
    stdout: "pipe",
    stderr: "pipe",
    timeout: 15_000,
  });
  const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0) throw new Error(`em tasks exited ${code}: ${(err || out).trim().split("\n").pop()}`);
  return parseTasks(out);
}

/** Every listed project's tasks, each tagged with its project; a project whose board cannot be read is named in `failed`. */
export async function listAllTasks(status: string, projects: string[]): Promise<{ tasks: EmTask[]; failed: string[] }> {
  const results = await Promise.allSettled(projects.map(async (project) => (await listEmTasks(status, project)).map((t) => ({ ...t, project }))));
  const failed = projects.filter((_, i) => results[i]!.status === "rejected");
  return { tasks: results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])), failed };
}

export const SETTABLE = ["todo", "in-progress", "done", "blocked", "failed"] as const;

/** A task id as `em` prints them: letters, digits, `.`, `_`, `-`; never starting with `-`, so it cannot pass as an option. */
export const isTaskId = (id: unknown): id is string => typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/.test(id);

async function runEm(args: string[], project: string, env: Record<string, string | undefined>): Promise<string> {
  const proc = Bun.spawn([env.EM_BIN ?? "em", ...args, "--root", join(projectsRoot(), project)], { stdout: "pipe", stderr: "pipe", timeout: 15_000 });
  const [out, err, code] = await Promise.all([new Response(proc.stdout).text(), new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0) throw new Error(`em ${args[0]} exited ${code}: ${(err || out).trim().split("\n").pop()}`);
  return out;
}

/** Set one task's status on a project's board (`em update-task`). */
export async function setTaskStatus(project: string, id: string, status: string, env: Record<string, string | undefined> = process.env): Promise<void> {
  if (!(SETTABLE as readonly string[]).includes(status)) throw new Error(`Unknown status: ${status}`);
  await runEm(["update-task", id, "--status", status], project, env);
}

export const MAX_NOTE = 2000;

/** Adds a note to a task (`em update-task --notes`, which appends); `=` keeps a note that starts with `-` from being read as an option. */
export async function addTaskNote(project: string, id: string, note: string, env: Record<string, string | undefined> = process.env): Promise<void> {
  await runEm(["update-task", id, `--notes=${note}`], project, env);
}

export interface TaskDetail {
  task_id: string;
  feature_slug: string;
  phase: string | null;
  file_path: string | null;
  status: string;
  notes: string | null;
  time_spent_mins: number | null;
  human_time_mins: number | null;
  total_tokens: number | null;
  tokens_estimated: boolean;
  implementer: string | null;
  lane: string | null;
  updated_at: string | null;
}

const text = (v: unknown): string | null => (v == null || v === "" ? null : String(v));
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** The fields of `em task <id> --json` the phone shows; the CLI prints tracing lines before the object. */
export function parseTaskDetail(stdout: string): TaskDetail {
  const at = stdout.search(/^\{/m);
  if (at < 0) throw new Error("em printed no task");
  const r = JSON.parse(stdout.slice(at)) as Record<string, unknown>;
  const who = [text(r.implementer_type), text(r.implementer_model)].filter(Boolean).join(" · ");
  return {
    task_id: String(r.task_id ?? ""),
    feature_slug: String(r.feature_slug ?? ""),
    phase: text(r.phase),
    file_path: text(r.file_path),
    status: String(r.status ?? ""),
    notes: text(r.notes),
    time_spent_mins: num(r.time_spent_mins),
    human_time_mins: num(r.human_time_mins),
    total_tokens: num(r.total_tokens),
    tokens_estimated: Boolean(r.tokens_estimated),
    implementer: who || text(r.assigned_to),
    lane: text(r.lane),
    updated_at: text(r.updated_at),
  };
}

export async function getTaskDetail(project: string, id: string, env: Record<string, string | undefined> = process.env): Promise<TaskDetail> {
  return parseTaskDetail(await runEm(["task", id, "--json"], project, env));
}
