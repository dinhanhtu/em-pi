// Types of GET /api/monitor and /api/monitor/plan, and the few pure steps the Monitor view takes on them.

export interface MonPane {
  paneId: string;
  name: string;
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
}

export interface MonIssue {
  kind: "waiting" | "task" | "context" | "unpushed" | "long" | "quota";
  level: "high" | "med";
  text: string;
  paneId?: string;
  project?: string;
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

export interface MonitorData {
  at: number;
  panes: MonPane[];
  projects: ProjectLoad[];
  issues: MonIssue[];
  openTasks: number;
  failedBoards: string[];
}

export interface PlanLine {
  task: string;
  taskId: string | null;
  project: string;
  minutes: number;
  paneId: string | null;
  pane: string | null;
  why: string;
}

export interface PlanData {
  settings: { enabled: boolean; time: string; tz: string; notify: boolean; model: string; paneIds: string[] | null };
  plan: { for: string; madeAt: number; summary: string; lines: PlanLine[] } | null;
  status: { state: "idle" } | { state: "working"; since: number } | { state: "failed"; error: string };
}

export const hoursLabel = (min: number): string => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`);

export interface PaneWork {
  paneId: string | null;
  pane: string;
  lines: PlanLine[];
  minutes: number;
}

/** The plan by the pane that does it, the busiest first; the lines no pane could take come last, as the panes to open. */
export function planByPane(lines: PlanLine[]): PaneWork[] {
  const groups = new Map<string, PaneWork>();
  for (const l of lines) {
    const key = l.paneId ?? "";
    const g = groups.get(key) ?? { paneId: l.paneId, pane: l.pane ?? "No pane yet", lines: [], minutes: 0 };
    g.lines.push(l);
    g.minutes += l.minutes;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => Number(a.paneId === null) - Number(b.paneId === null) || b.minutes - a.minutes);
}

/** What Send types into the pane for a group: its tasks in order, with the board's ids so the agent can find and update them. */
export function sendText(g: PaneWork, day: string): string {
  const rows = g.lines.map((l, i) => `${i + 1}. ${l.task}${l.taskId ? ` (task ${l.taskId})` : ""}, about ${hoursLabel(l.minutes)}`);
  return `Plan for ${day}, in this order:\n${rows.join("\n")}`;
}

/** A plan's day as "Wed 11 Dec" from its YYYY-MM-DD; the date is read as local, so no zone shifts it. */
export function dayLabel(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y!, m! - 1, d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}
