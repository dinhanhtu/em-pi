import type { SessionAgent } from "./session.ts";
import type { QuotaWindow } from "./stats.ts";

export type Status = "attention" | "working" | "idle";

export interface Pane {
  paneId: string;
  target: string;
  session: string;
  windowName: string;
  command: string;
  /** The branch and uncommitted count of the folder; null until it is read, or when it is no repository. */
  git?: {
    branch: string | null;
    head: string | null;
    changed: number;
    ahead: number;
    behind: number;
    upstream?: string | null;
    remote?: { name: string; url: string } | null;
  } | null;
  cwd: string;
  focused: boolean;
  isOmp: boolean;
  agent: string | null;
  nested: boolean;
  busy: boolean;
  status: Status;
  /** The last half hour as runs of one status (ms), for agent panes. */
  activity?: { from: number; to: number; s: Status }[];
  /** The tool a working agent has called and has no result for yet. */
  tool?: { name: string; text: string } | null;
  /** Background jobs an omp is waiting on, read off its screen. */
  jobs?: { kind: string; label: string; done: number | null; total: number | null; elapsed: string }[];
  /** Sub-agents it ran in the last half hour; `parent` is the sub-agent that spawned it, null for the agent itself. */
  subs?: { id: string; name: string; parent: string | null; working: boolean }[];
  lastChange: number;
  /** When the run that is going on began (ms), for a working omp whose log reaches back to it. */
  runStart?: number | null;
  lastPrompt?: string | null;
  /** What omp titled the session in this pane, once it has. */
  sessionTitle?: string | null;
  /** What autopilot last answered or left in this pane in the past hour. */
  /** Ms until autopilot looks at a question waiting in this pane (it gives a person the wait first). */
  autopilotIn?: number | null;
  autopilot?: { at: number; action: "answered" | "left" | "resolved"; answer?: string; why: string } | null;
  /** The first words of what an omp agent last said. */
  lastReply?: string | null;
  /** Preserved markdown of the agent's last reply for card preview. */
  lastReplyMd?: string | null;
  /** Images attached to the agent's last reply. */
  lastReplyImages?: string[];
  totals?: { cost: number | null; tokens: number; input?: number; output?: number } | null; // session total for the agent in this pane; input and output only where the agent logs them (omp)
  /** How full an omp pane's context is (Claude Code and agy panes have none in the list). */
  context?: { tokens: number; window: number | null; model: string | null; provider?: string | null; last?: { input: number; output: number; cache: number } } | null;
  /** The next message the agent itself suggests in its empty input box (omp, Claude Code), when it is idle. */
  ghost?: string | null;
  /** Short recap of the finished turn (agy, generated locally), when idle. */
  recap?: string | null;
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
  /** How often this omp session's context was compacted lately; absent when it was not in the last day. */
  compactions?: { lastHour: number; last24h: number; lastAt: number };
  /** Anthropic accounts an omp pane can be moved to (`value` is what /session pin takes). */
  pinChoices?: { value: string; label: string; windows: QuotaWindow[] }[];
  /** An omp that has not published its account, which can be asked. */
  canDetect?: boolean;
  /** When omp was asked (ms): the account above is its answer. */
  detectedAt?: number;
}

export interface Project {
  name: string;
  git: boolean;
  open: number; // panes already working in it
}

/** What a tapped project row opens to: its git state, the panes working in it and its latest sessions. */
export interface ProjectDetail {
  git: { branch: string | null; head: string | null; changed: number; ahead: number; behind: number; subject: string | null; at: number | null } | null;
  panes: { paneId: string; name: string; agent: string | null; status: Status }[];
  sessions: { id: string; agent: "omp" | "claude" | "agy"; title: string; updated: number }[];
}

/** Where a new pane opens on this host: a live rex server, else tmux, else the dashboard's own process. */
export type OpenTarget = "rex" | "tmux" | "pty";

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
