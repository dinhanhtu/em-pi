import type { SessionAgent } from "./session.ts";

export type StatsRange = "today" | "7d" | "30d" | "all";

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
  /** The same stretch one range earlier; null for "all". */
  previous: { requests: number; cost: number; tokens: number } | null;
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
  /** The same stretch one range earlier (cost null where the agent records no price); absent for "all". */
  before?: { cost: number | null; tokens: number } | null;
}

/** A notification the server raised: sent, or held back by a snooze or a pane's mute. */
export interface AlertItem {
  id: string;
  at: number;
  title: string;
  body: string;
  kind: string | null;
  paneId: string | null;
  view: "stats" | "inbox" | "monitor" | null;
  held: boolean;
  muted?: boolean;
}

export interface QuotaPace {
  pctPerHour: number;
  etaHours: number | null;
  paceIndex: number | null;
  source: "panes" | "avg";
  paneShares?: { label: string; pct: number }[];
}

export interface QuotaWindow {
  /** "month" is the Alibaba Token Plan's credits; `label` then names the window. */
  key: "5h" | "7d" | "month";
  label?: string;
  remaining: number;
  resetsAt: number | null;
  pace?: QuotaPace;
}

export interface QuotaProvider {
  id: string;
  label: string;
  /** Unix seconds the numbers were read, set only when they are the last known and not a current reading. */
  staleAt?: number;
  /** Open panes drawing on this provider and how many of them spent some of it in the last 15 minutes; absent when no pane uses it. */
  panes?: { open: number; active: number };
  windows: QuotaWindow[];
}

export interface Quota {
  fetchedAt: number | null;
  providers: QuotaProvider[];
}
