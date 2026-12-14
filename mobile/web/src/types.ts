export type Status = "attention" | "working" | "idle";

export interface Pane {
  paneId: string;
  target: string;
  session: string;
  windowName: string;
  command: string;
  /** The branch and uncommitted count of the folder; null until it is read, or when it is no repository. */
  git?: { branch: string | null; head: string | null; changed: number; ahead: number; behind: number } | null;
  cwd: string;
  focused: boolean;
  isOmp: boolean;
  agent: string | null;
  nested: boolean;
  busy: boolean;
  status: Status;
  lastChange: number;
  /** When the run that is going on began (ms), for a working omp whose log reaches back to it. */
  runStart?: number | null;
  lastPrompt?: string | null;
  /** The first words of what an omp agent last said. */
  lastReply?: string | null;
  totals?: { cost: number | null; tokens: number; input?: number; output?: number } | null; // session total for the agent in this pane; input and output only where the agent logs them (omp)
  /** How full an omp pane's context is (Claude Code and agy panes have none in the list). */
  context?: { tokens: number; window: number | null; model: string | null; provider?: string | null; last?: { input: number; output: number; cache: number } } | null;
  /** The next message the agent itself suggests in its empty input box (omp, Claude Code), when it is idle. */
  ghost?: string | null;
  preview: string;
  collabLink: string | null;
  /** The name given to this pane, or null. */
  name?: string | null;
  /** When the pane was pinned to the top of the list, or null. */
  pinnedAt: number | null;
  /** When the mute on its finished and idle notifications ends, or null. */
  mutedUntil: number | null;
  /** The pane is watched: one notification when its current run ends. */
  watching: boolean;
}

/** A session that is open in a pane now. */
export interface OpenSession {
  id: string;
  paneId: string;
  agent: SessionAgent;
  label: string;
}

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

/** What one device wants pushed (see `mobile/push-prefs.ts`). */
export interface NotifyPrefs {
  finish: boolean;
  needs: boolean;
  idle: boolean;
  digest?: boolean; // absent: on
  budget?: boolean; // absent: on
  quota?: boolean; // absent: on
  stalled?: boolean; // absent: off
  gate?: boolean; // absent: on
  quiet: { from: string; to: string; tz: string } | null;
}

/** A saved message to send to an agent with a tap. */
export interface Snippet {
  id: string;
  text: string;
  project?: string; // kept for one project; absent: shown in every pane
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

export interface Task {
  task_id: string;
  feature_slug: string;
  description: string;
  status: string;
  phase: string | null;
  project?: string; // set when every project is listed together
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

export interface Screen {
  ok: boolean;
  lines: string;
  interactive: boolean;
  agent: string | null;
  busy: boolean; // the agent is working: its output is still changing
  agentStatus: Status; // the same as in the pane list: needs you, working or idle
  since: number | null; // when the output last changed (ms), null until it has been seen to change
  runStart?: number | null; // when the run that is going on began (ms), for a working omp
  launch: "shell" | "nvim" | null; // where an agent could be started when none runs here
  project: string;
  /** The name given to this pane, or null. */
  name?: string | null;
  label: string;
  /** When the pane was pinned to the top of the pane list, or null. */
  pinnedAt: number | null;
  /** When the mute on its finished and idle notifications ends, or null. */
  mutedUntil?: number | null;
  /** One notification is asked for when the current run ends. */
  watching: boolean;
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
  | { name: "sessions" }
  | { name: "session"; id: string; jump?: Jump }
  | { name: "tasks" }
  | { name: "stats" }
  | { name: "devices" }
  | { name: "pc" }
  | { name: "pi" }
  | { name: "projects" }
  | { name: "pins" }
  | { name: "alerts" }
  | { name: "inbox" }
  | { name: "share" };

/** A notification the server raised: sent, or held back by a snooze or a pane's mute. */
export interface AlertItem {
  id: string;
  at: number;
  title: string;
  body: string;
  kind: string | null;
  paneId: string | null;
  view: "stats" | "inbox" | null;
  held: boolean;
  muted?: boolean;
}

export interface QuotaWindow {
  /** "month" is the Alibaba Token Plan's credits; `label` then names the window. */
  key: "5h" | "7d" | "month";
  label?: string;
  remaining: number;
  resetsAt: number | null;
}

export interface QuotaProvider {
  id: string;
  label: string;
  windows: QuotaWindow[];
}

export interface Quota {
  fetchedAt: number | null;
  providers: QuotaProvider[];
}

export type StatsRange = "today" | "7d" | "30d" | "all";
export type SessionAgent = "omp" | "agy" | "claude";
/** The Alibaba Token Plan is a slice of omp (its provider), reported beside the agents rather than summed with them. */
export type StatsSource = SessionAgent | "alibaba";

export interface StatsTotals {
  requests: number;
  errors: number;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  cost: number;
}

export interface StatsGroup extends StatsTotals {
  name: string;
}

export interface StatsReport {
  source: StatsSource;
  range: StatsRange;
  asOf: number | null;
  overall: StatsTotals & { cacheRate: number; avgTtftMs: number | null; tokensPerSecond: number | null };
  byModel: StatsGroup[];
  byFolder: StatsGroup[];
  series: { label: string; requests: number; cost: number; tokens: number }[];
}

export interface SystemInfo {
  battery: { percent: number; status: string; minutesLeft: number | null } | null;
  cpu: { percent: number; cores: number; load1: number | null } | null;
  memory: { totalBytes: number; usedBytes: number; swapUsedBytes: number } | null;
  disk: { path: string; totalBytes: number; freeBytes: number } | null;
  /** Whether the host has tmux; `hint` says how to get it, and is present only when it does not. */
  tmux?: { available: boolean; hint?: string };
  /** Where panes run: tmux, or inside this dashboard's process when tmux is absent. */
  panes?: { backend: "tmux" | "pty" };
}

export interface AgentTotal {
  source: StatsSource;
  available: boolean;
  requests: number;
  cost: number | null;
  tokens: number;
  asOf: number | null;
}

export interface Project {
  name: string;
  git: boolean;
  open: number; // panes already working in it
}

export interface AskField {
  question: string;
  multi: boolean;
  options: { label: string; checked: boolean; disabled: boolean }[];
  /** The question takes a typed answer (omp's "Other" row). */
  other?: boolean;
}
export interface AskInfo {
  id: string;
  fields: AskField[];
  supported: boolean;
}

export interface Approval {
  kind: "tool" | "confirm" | "numbered" | "buttons";
  question: string;
  id: string;
  tool: string;
  detail: string;
  options: string[];
}

export interface GitFile {
  path: string;
  from?: string;
  index: string;
  worktree: string;
  untracked?: boolean;
  conflict?: boolean;
}

export interface GitRepo {
  root: string;
  name: string;
  branch: string | null;
  head: string | null;
  upstream: string | null;
  ahead: number;
  behind: number;
  files: GitFile[];
}

export interface GitCommit {
  hash: string;
  short: string;
  author: string;
  date: string;
  refs: string[];
  subject: string;
}

export interface GitCommitFile {
  path: string;
  from?: string;
  status: string;
}

export interface GitCommitDetail extends GitCommit {
  body: string;
  files: GitCommitFile[];
}

export interface GitBranch {
  name: string;
  current: boolean;
  upstream: string | null;
}

/** The agent in a pane, the account it uses, and what is left on that account. */
export interface PaneAccount {
  agent: string;
  provider: string | null;
  account: string | null;
  windows: QuotaWindow[];
  fetchedAt: number | null;
  note?: string;
  candidates?: { label: string; windows: QuotaWindow[] }[];
  /** How full the agent's context is; window is null where the model's is unknown. */
  context?: { tokens: number; window: number | null; model: string | null };
  /** An omp that has not published its account, which can be asked. */
  canDetect?: boolean;
  /** When omp was asked (ms): the account above is its answer. */
  detectedAt?: number;
}

/** A message waiting to be typed into a pane: when its time has come and the agent is idle. */
export interface Queued {
  id: string;
  paneId: string;
  text: string;
  /** How many pictures go with it. */
  pictures?: number;
  /** Not before this (ms). */
  notBefore: number;
  createdAt: number;
}

export interface GateOption {
  id: string;
  label: string;
  detail?: string;
}

export interface GateAnswer {
  selected: string[];
  text?: string;
  by: string;
  at: string;
}

export interface GateItem {
  id: string;
  routine: string;
  run: string;
  step: string;
  title: string;
  body: string;
  options: GateOption[];
  multi: boolean;
  min: number;
  /** `text`: answered by typing; `min` and `max` are characters. */
  input?: "text";
  max?: number;
  placeholder?: string;
  created: string;
  expires: string | null;
  status: "open" | "answered" | "expired" | "cancelled";
  answer: GateAnswer | null;
}

export interface RoutineStep {
  id: string;
  status: string;
  items?: number;
  error?: string;
  /** For a step waiting to be tried again: when (RFC 3339). */
  retryAt?: string;
  /** For a step waiting for the person: when it began waiting. */
  since?: string;
  /** When it began (ms since the epoch), and how long it ran in ms once it ended. */
  began?: number;
  took?: number;
}

export interface RoutineRun {
  routine: string;
  /** The end of what the last step printed, on a finished run. */
  result?: string;
  /** On a run that is not finished: the result of the newest finished run before it. */
  previous?: { key: string; finished: string | null; result: string };
  /** On a running run: how long the routine's finished runs usually took, in ms (only when at least 3 did, and none asked the person). */
  usualMs?: number;
  key: string;
  status: "running" | "waiting" | "done" | "failed" | "abandoned";
  manual: boolean;
  started: string;
  finished: string | null;
  error: string | null;
  steps: RoutineStep[];
  /** The command running now, and whether a tick is really holding the run (only sent for a run marked running). */
  current?: { step: string; since: string };
  live?: boolean;
  task?: { index: number; total: number; pass: number; label: string };
}

/** A choice the routine file declares, such as which model a run uses. */
export interface RoutineOption {
  key: string;
  label: string;
  choices: string[];
  default: string;
  value: string;
}

export interface KnownRoutine {
  name: string;
  file?: string;
  description: string;
  days: string[];
  windows: string[];
  repeat: string | null;
  steps: number;
  paused?: { until: string | null } | null;
  next?: string | null;
  /** What a scheduled run is waiting for (a Wi-Fi network or a Bluetooth device), or null. */
  waiting?: string | null;
  loop?: { tasks: number | null; from: string | null; max: number | null; until: string | null; pass: number; over: string | null } | null;
  /** What each step does, in order. */
  plan?: PlanStep[];
  /** The folder the routine names for its commands, and the project whose `.em/routines` holds its file. */
  cwd?: string | null;
  project?: string | null;
  options?: RoutineOption[];
}

export interface PlanStep {
  id: string;
  kind: string;
  what: string;
  timeout: string | null;
  retries?: number;
  on_error?: string;
  /** The steps an `each` repeats. */
  steps?: PlanStep[];
}

export interface BadRoutineFile {
  file: string;
  error: string;
}
