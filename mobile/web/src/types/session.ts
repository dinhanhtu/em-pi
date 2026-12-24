export type SessionAgent = "omp" | "agy" | "claude";

export interface SessionRow {
  id: string;
  agent: SessionAgent;
  project: string;
  cwd: string;
  title: string;
  routine?: string; // the routine that started it, when one did
  updated: number;
  size: number;
  cost?: number; // USD, omp and Claude Code sessions; sub-agents of Claude Code and agy have an estimate
  costEst?: boolean; // that cost is allocated or priced from rates, not recorded
  costPartial?: boolean; // and some requests had no rate, so it is a floor
  tokens?: number; // input, output and cached; agy has no price, so this is its only total
  input?: number; // uncached prompt tokens, counting what it spawned
  output?: number;
  model?: string; // the one it ran on itself
  provider?: string; // omp: who serves that model (e.g. alibaba-token-plan)
  agentName?: string; // sub-agents: what it was spawned as
  children?: SessionRow[]; // sub-agents under this one, each with its own nested
}

export interface Entry {
  id: string;
  ts: string;
  kind: "user" | "assistant" | "tool" | "result" | "marker";
  text: string;
  tool?: string;
  truncated?: boolean;
  images?: string[];
  at?: number; // where its line starts in the session file
  diff?: string; // a file-changing tool call, or an omp edit result: "+" lines added, "-" removed, "@" the file or operation
}

/** A message pinned in a session, to come back to. */
export interface Pin {
  session: string;
  id: string;
  at: number;
  ts: string;
  kind: "user" | "assistant" | "tool" | "result";
  snippet: string;
  project?: string;
  title?: string;
  pinnedAt: number;
}

/** A message that matches a transcript search; `at` is where to open the session so that it comes first. */
export interface Hit {
  id: string;
  at: number;
  ts: string;
  kind: Entry["kind"];
  tool?: string;
  snippet: string;
}

export interface SessionHits {
  id: string;
  agent: SessionAgent;
  project: string;
  title: string;
  updated: number;
  hits: Hit[];
}

export interface Found {
  results: SessionHits[];
  searched: number;
  total: number;
  partial: boolean;
}

export interface Jump {
  at: number;
  hit: string;
  q?: string; // the words the message was found for, marked once it is open
}

export type Route =
  | { name: "panes" }
  | { name: "pane"; id: string }
  | { name: "terminal"; id: string }
  | { name: "git"; id: string }
  | { name: "explorer"; id: string }
  | { name: "console"; id: string }
  | { name: "globalConsole" }
  | { name: "sessions" }
  | { name: "session"; id: string; jump?: Jump }
  | { name: "tasks" }
  | { name: "stats" }
  | { name: "devices" }
  | { name: "pc" }
  | { name: "projects" }
  | { name: "pins" }
  | { name: "alerts" }
  | { name: "inbox" }
  | { name: "monitor" }
  | { name: "share" };
