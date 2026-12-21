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
  title?: string | null;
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
  /** Lines of one stage may run together; a plan saved before stages existed has none, which reads as stage 1. */
  stage?: number;
  why: string;
  /** Ticked off by the person: listed, but not sent and not counted. */
  skip?: boolean;
}

export const stageNo = (l: { stage?: number }): number => l.stage ?? 1;

export interface PlanData {
  settings: { enabled: boolean; time: string; tz: string; notify: boolean; model: string; paneIds: string[] | null };
  plan: { for: string; madeAt: number; summary: string; model?: string; lines: PlanLine[]; chat?: { from: "you" | "plan"; text: string }[] } | null;
  status: { state: "idle" } | { state: "working"; since: number } | { state: "failed"; error: string };
  auto: { state: "off" | "planning" | "running" | "stopped" | "done"; at: number; stage: number; message: string };
}

export const hoursLabel = (min: number): string => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`);

/** A plan line with its place in the saved plan, which the server's line edits address. */
export type IndexedLine = PlanLine & { index: number };

export interface PaneWork {
  paneId: string | null;
  pane: string;
  lines: IndexedLine[];
  minutes: number;
}

/** The plan by the pane that does it, the busiest first; the lines no pane could take come last, as the panes to open. Within a pane the earlier stage comes first, then the plan's own order. */
export function planByPane(lines: PlanLine[]): PaneWork[] {
  const groups = new Map<string, PaneWork>();
  lines.forEach((line, index) => {
    const key = line.paneId ?? "";
    const g = groups.get(key) ?? { paneId: line.paneId, pane: line.pane ?? "No pane yet", lines: [], minutes: 0 };
    g.lines.push({ ...line, index });
    if (!line.skip) g.minutes += line.minutes;
    groups.set(key, g);
  });
  for (const g of groups.values()) g.lines.sort((a, b) => stageNo(a) - stageNo(b) || a.index - b.index);
  return [...groups.values()].sort((a, b) => Number(a.paneId === null) - Number(b.paneId === null) || b.minutes - a.minutes);
}

export interface StageRun {
  stage: number;
  tasks: number;
  panes: number;
  minutes: number;
}

/** The run order: each stage with how many tasks start together, on how many panes. A stage's lines with no pane yet count as tasks but not as a pane. */
export function stageRuns(lines: PlanLine[]): StageRun[] {
  const by = new Map<number, { tasks: number; panes: Set<string>; minutes: number }>();
  for (const l of lines) {
    if (l.skip) continue;
    const s = by.get(stageNo(l)) ?? { tasks: 0, panes: new Set<string>(), minutes: 0 };
    s.tasks++;
    s.minutes += l.minutes;
    if (l.paneId) s.panes.add(l.paneId);
    by.set(stageNo(l), s);
  }
  return [...by].sort((a, b) => a[0] - b[0]).map(([stage, s]) => ({ stage, tasks: s.tasks, panes: s.panes.size, minutes: s.minutes }));
}

/** What Send types into the pane for a group: its tasks in order of stage, with the board's ids so the agent can find and update them. A later stage waits for the person's word, since the agent cannot see the other panes. */
export function sendText(group: PaneWork, day: string): string {
  const g = { ...group, lines: group.lines.filter((l) => !l.skip) };
  const staged = g.lines.some((l) => stageNo(l) > 1);
  const rows = g.lines.map((l, i) => `${i + 1}. ${staged ? `[stage ${stageNo(l)}] ` : ""}${l.task}${l.taskId ? ` (task ${l.taskId})` : ""}, about ${hoursLabel(l.minutes)}`);
  const rule = staged ? "\nStart with the lowest stage. Begin a later stage only when I say the earlier ones are done." : "";
  return `Plan for ${day}, in this order:\n${rows.join("\n")}${rule}`;
}

/** A plan's day as "Wed 11 Dec" from its YYYY-MM-DD; the date is read as local, so no zone shifts it. */
export function dayLabel(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y!, m! - 1, d).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
}
