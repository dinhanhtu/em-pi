// The monitor: one read of the whole day, from what the server already knows. Every pane's workload by project, each project's
// task board, and the issues that need the person today. No model is involved, so the numbers are never late or invented.

import { listAllTasks, taskProjects, type EmTask } from "./emtasks.ts";
import { projectsRoot } from "./projects.ts";
import { readQuota, type QuotaProvider } from "./quota.ts";
import { paneSnapshot } from "./snapshot.ts";

export interface MonPane {
  paneId: string;
  name: string;
  /** The project folder: the board and the plan are kept per project. */
  folder: string;
  agent: string;
  status: "attention" | "working" | "idle";
  forMs: number;
  model: string | null;
  contextPercent: number | null;
  branch: string | null;
  changed: number;
  ahead: number;
  lastPrompt: string | null;
  /** What omp titled the session of a pane that has no name of its own; a name already says what the pane is. */
  title?: string | null;
}

export type IssueKind = "waiting" | "task" | "context" | "unpushed" | "long" | "quota";
export interface Issue {
  kind: IssueKind;
  level: "high" | "med";
  text: string;
  paneId?: string;
  project?: string;
}

export interface OpenTask extends EmTask {
  project: string;
}

export interface BoardCount {
  todo: number;
  inProgress: number;
  blocked: number;
  failed: number;
  done: number;
}

export interface ProjectLoad {
  project: string;
  panes: number;
  waiting: number;
  working: number;
  idle: number;
  tasks: BoardCount | null;
}

export interface Monitor {
  at: number;
  panes: MonPane[];
  projects: ProjectLoad[];
  issues: Issue[];
  /** Tasks still to do, in progress, blocked or failed, across every project's board. */
  open: OpenTask[];
  /** Boards that could not be read: their tasks are missing from the numbers. */
  failedBoards: string[];
}

/** The part of a pane the monitor reads; paneSnapshot's rows have more. */
export interface SnapRow {
  paneId: string;
  name: string;
  cwd: string;
  target: string;
  agent: string | null;
  status: "attention" | "working" | "idle";
  lastChange: number;
  runStart: number | null;
  lastPrompt: string | null;
  sessionTitle?: string | null;
  context: { tokens: number; window?: number | null; model?: string | null } | null;
  git: { branch: string | null; changed: number; ahead: number } | null;
}

export const CONTEXT_HIGH = 85;
export const LONG_RUN_MS = 60 * 60_000;
export const QUOTA_LOW = 20;
const OPEN = new Set(["todo", "in-progress", "blocked", "failed"]);

/** The project a working directory belongs to: the first folder under the projects root, so a pane in `em/rust-core` still counts for `em`. */
export function projectOf(cwd: string, root: string): string {
  const base = root.replace(/\/+$/, "");
  if (cwd.startsWith(`${base}/`)) return cwd.slice(base.length + 1).split("/")[0] ?? "";
  return cwd.split("/").filter(Boolean).pop() ?? "";
}

export function monPanes(rows: SnapRow[], now: number, root: string = projectsRoot()): MonPane[] {
  return rows
    .filter((p) => p.agent !== null)
    .map((p) => {
      const folder = projectOf(p.cwd, root);
      const since = p.status === "working" ? (p.runStart ?? p.lastChange) : p.lastChange;
      return {
        paneId: p.paneId,
        name: p.name || folder || p.target,
        folder,
        agent: p.agent!,
        status: p.status,
        forMs: Math.max(0, now - since),
        model: p.context?.model ?? null,
        contextPercent: p.context?.window ? Math.min(100, (p.context.tokens / p.context.window) * 100) : null,
        branch: p.git?.branch ?? null,
        changed: p.git?.changed ?? 0,
        ahead: p.git?.ahead ?? 0,
        lastPrompt: p.lastPrompt,
        title: p.name ? null : p.sessionTitle ?? null,
      };
    });
}

const span = (ms: number): string => (ms < 90 * 60_000 ? `${Math.max(1, Math.round(ms / 60_000))} min` : `${Math.round(ms / 360_000) / 10} h`);

/** What needs the person today, worst first. */
export function buildIssues(panes: MonPane[], open: OpenTask[], quota: QuotaProvider[]): Issue[] {
  const out: Issue[] = [];
  for (const p of panes) {
    if (p.status === "attention") out.push({ kind: "waiting", level: "high", text: `${p.name} waits for you (${span(p.forMs)})`, paneId: p.paneId, project: p.folder });
    if (p.contextPercent !== null && p.contextPercent >= CONTEXT_HIGH) out.push({ kind: "context", level: "med", text: `${p.name}: context ${Math.round(p.contextPercent)}% full`, paneId: p.paneId, project: p.folder });
    if (p.ahead > 0 && p.status !== "working") out.push({ kind: "unpushed", level: "med", text: `${p.name}: ${p.ahead} commit${p.ahead === 1 ? "" : "s"} not pushed`, paneId: p.paneId, project: p.folder });
    if (p.status === "working" && p.forMs >= LONG_RUN_MS) out.push({ kind: "long", level: "med", text: `${p.name} has run for ${span(p.forMs)}`, paneId: p.paneId, project: p.folder });
  }
  // One line per project and state: a board can hold dozens of failed tasks, and each line would bury the panes that wait.
  for (const [status, level] of [["failed", "high"], ["blocked", "med"]] as const) {
    const per = new Map<string, OpenTask[]>();
    for (const t of open) if (t.status === status) per.set(t.project, [...(per.get(t.project) ?? []), t]);
    for (const [project, ts] of per) {
      const first = (ts[0]!.description || ts[0]!.feature_slug || ts[0]!.task_id).replace(/\s+/g, " ").trim();
      out.push({ kind: "task", level, text: ts.length === 1 ? `${project}: task ${status}, ${first.slice(0, 100)}` : `${project}: ${ts.length} tasks ${status}, e.g. ${first.slice(0, 80)}`, project });
    }
  }
  for (const prov of quota) {
    for (const w of prov.windows) {
      if (w.remaining >= QUOTA_LOW) continue;
      out.push({ kind: "quota", level: w.remaining < QUOTA_LOW / 2 ? "high" : "med", text: `${prov.label} ${w.label ?? w.key}: ${Math.round(w.remaining)}% left` });
    }
  }
  return out.sort((a, b) => Number(b.level === "high") - Number(a.level === "high"));
}

/** Per project: its panes by state and its board. A project with a board but no pane still shows, as the plan may have to open one. */
export function projectLoads(panes: MonPane[], open: OpenTask[], done: Map<string, number>, boards: string[]): ProjectLoad[] {
  const names = new Set([...panes.map((p) => p.folder), ...boards]);
  const rows: ProjectLoad[] = [...names].map((project) => {
    const mine = panes.filter((p) => p.folder === project);
    const of = (s: string): number => open.filter((t) => t.project === project && t.status === s).length;
    return {
      project,
      panes: mine.length,
      waiting: mine.filter((p) => p.status === "attention").length,
      working: mine.filter((p) => p.status === "working").length,
      idle: mine.filter((p) => p.status === "idle").length,
      tasks: boards.includes(project) ? { todo: of("todo"), inProgress: of("in-progress"), blocked: of("blocked"), failed: of("failed"), done: done.get(project) ?? 0 } : null,
    };
  });
  // Busiest first: waiting panes, then working ones, then the open tasks.
  const weight = (r: ProjectLoad): number => r.waiting * 1000 + r.working * 100 + (r.tasks ? r.tasks.todo + r.tasks.inProgress + r.tasks.blocked + r.tasks.failed : 0);
  return rows.sort((a, b) => weight(b) - weight(a) || a.project.localeCompare(b.project));
}

const BOARD_TTL_MS = 60_000;
let boardCache: { at: number; tasks: EmTask[]; failed: string[]; boards: string[] } | null = null;

/** Each board is read by the `em` CLI, so the monitor's polls share one read a minute. */
async function boards(now: number): Promise<NonNullable<typeof boardCache>> {
  if (boardCache && now - boardCache.at < BOARD_TTL_MS) return boardCache;
  const names = taskProjects();
  const r = await listAllTasks("all", names).catch(() => ({ tasks: [] as EmTask[], failed: names }));
  boardCache = { at: now, tasks: r.tasks, failed: r.failed, boards: names.filter((n) => !r.failed.includes(n)) };
  return boardCache;
}

export async function gatherMonitor(now = Date.now()): Promise<Monitor> {
  const [rows, board] = await Promise.all([paneSnapshot(), boards(now)]);
  const panes = monPanes(rows as SnapRow[], now);
  const open = board.tasks.filter((t): t is OpenTask => OPEN.has(t.status) && typeof t.project === "string");
  const done = new Map<string, number>();
  for (const t of board.tasks) if (t.status === "done" && t.project) done.set(t.project, (done.get(t.project) ?? 0) + 1);
  return {
    at: now,
    panes,
    projects: projectLoads(panes, open, done, board.boards),
    issues: buildIssues(panes, open, readQuota().providers),
    open,
    failedBoards: board.failed,
  };
}
