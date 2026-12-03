export type Status = "attention" | "working" | "idle";

export interface Pane {
  paneId: string;
  target: string;
  session: string;
  windowName: string;
  command: string;
  cwd: string;
  focused: boolean;
  isOmp: boolean;
  agent: string | null;
  nested: boolean;
  busy: boolean;
  status: Status;
  lastChange: number;
  lastPrompt?: string | null;
  preview: string;
  collabLink: string | null;
}

export interface SessionRow {
  id: string;
  agent: "omp" | "agy";
  project: string;
  cwd: string;
  title: string;
  updated: number;
  size: number;
}

export interface Entry {
  id: string;
  ts: string;
  kind: "user" | "assistant" | "tool" | "result" | "marker";
  text: string;
  tool?: string;
  truncated?: boolean;
}

export interface Task {
  task_id: string;
  feature_slug: string;
  description: string;
  status: string;
  phase: string | null;
}

export interface Screen {
  ok: boolean;
  lines: string;
  interactive: boolean;
  agent: string | null;
  project: string;
  label: string;
}

export type Route =
  | { name: "panes" }
  | { name: "pane"; id: string }
  | { name: "sessions" }
  | { name: "session"; id: string }
  | { name: "tasks" };
