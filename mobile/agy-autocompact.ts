// Auto-compacts idle agy panes once context fill crosses the same percent threshold used by
// extensions/em-autocompact.ts on omp, by sending `/compact` through compactContext().
// agy has no JS extension hook for turn_end/ctx.compact(), so em-pi watches from outside.

import { appendFileSync, mkdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { resolveAgyTranscriptForCwd } from "./agy-hints.ts";
import { compactContext } from "./compact.ts";
import { readTail, type PaneContext } from "./pane-context.ts";
import { paneSnapshot } from "./snapshot.ts";

export const DEFAULT_AGY_AUTOCOMPACT_THRESHOLD = 40;
export const AGY_MIN_USER_TURNS = 2;
export const AGY_AUTOCOMPACT_COOLDOWN_MS = 5 * 60_000;
const CHECK_MS = 30_000;
const TAIL_BYTES = 256 * 1024;
const LOG_PATH = join(process.env.XDG_STATE_HOME ?? join(homedir(), ".local", "state"), "em-pi", "compaction.jsonl");

export interface AgyAutocompactConfig {
  enabled: boolean;
  thresholdPercent: number;
  cooldownMs: number;
}

export interface AgyCandidate {
  paneId: string;
  cwd: string;
  agent: string | null;
  status: "attention" | "working" | "idle";
  context: PaneContext | null;
}

export interface AgyTranscriptState {
  key: string;
  userTurns: number;
  justCompacted: boolean;
}

function parsePercent(raw: string | undefined): number | null {
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 100 ? parsed : null;
}

/** Reads opt-out and percent threshold, matching extensions/em-autocompact.ts env vars. */
export function loadAgyAutocompactConfig(env: Record<string, string | undefined> = process.env): AgyAutocompactConfig {
  const enabled = env.EM_AUTOCOMPACT !== "0" && env.EM_AGY_AUTOCOMPACT !== "0";
  const thresholdPercent =
    parsePercent(env.EM_AGY_AUTOCOMPACT_THRESHOLD) ??
    parsePercent(env.EM_AUTOCOMPACT_THRESHOLD) ??
    DEFAULT_AGY_AUTOCOMPACT_THRESHOLD;
  return { enabled, thresholdPercent, cooldownMs: AGY_AUTOCOMPACT_COOLDOWN_MS };
}

export function agyContextPercent(ctx: PaneContext | null): number | null {
  if (!ctx || !ctx.window || ctx.window <= 0) return null;
  return Math.min(100, (ctx.tokens / ctx.window) * 100);
}

/**
 * Pure: checks whether an agy transcript tail has at least `minUserTurns` USER_INPUT lines
 * and whether a CHECKPOINT already sits after the latest PLANNER_RESPONSE.
 */
export function inspectAgyTail(tail: string, minUserTurns = AGY_MIN_USER_TURNS): { userTurns: number; justCompacted: boolean } {
  let userTurns = 0;
  let lastMeaningful: "CHECKPOINT" | "PLANNER_RESPONSE" | "USER_INPUT" | null = null;
  for (const line of tail.split("\n")) {
    if (!line.startsWith("{")) continue;
    const isUser = line.includes('"USER_INPUT"');
    const isCheckpoint = line.includes('"CHECKPOINT"');
    const isPlanner = line.includes('"PLANNER_RESPONSE"');
    if (!isUser && !isCheckpoint && !isPlanner) continue;
    try {
      const o = JSON.parse(line) as { type?: string };
      if (o.type === "USER_INPUT") {
        userTurns++;
        lastMeaningful = "USER_INPUT";
      } else if (o.type === "CHECKPOINT") {
        lastMeaningful = "CHECKPOINT";
      } else if (o.type === "PLANNER_RESPONSE") {
        lastMeaningful = "PLANNER_RESPONSE";
      }
    } catch {
      continue;
    }
  }
  return { userTurns, justCompacted: lastMeaningful === "CHECKPOINT" };
}

export function readAgyTranscriptState(cwd: string): AgyTranscriptState | null {
  const ref = resolveAgyTranscriptForCwd(cwd);
  if (!ref) return null;
  try {
    const st = statSync(ref.file);
    const { userTurns, justCompacted } = inspectAgyTail(readTail(ref.file, TAIL_BYTES));
    return { key: `${ref.sessionId}:${st.size}:${Math.trunc(st.mtimeMs)}`, userTurns, justCompacted };
  } catch {
    return null;
  }
}

export function shouldAutoCompactAgy(
  pane: AgyCandidate,
  state: AgyTranscriptState | null,
  cfg: AgyAutocompactConfig,
  lastSent: { key: string; at: number } | undefined,
  now: number,
): boolean {
  if (!cfg.enabled || pane.agent !== "agy" || pane.status !== "idle") return false;
  const pct = agyContextPercent(pane.context);
  if (pct === null || pct < cfg.thresholdPercent) return false;
  if (!state || state.userTurns < AGY_MIN_USER_TURNS || state.justCompacted) return false;
  if (lastSent && (lastSent.key === state.key || now - lastSent.at < cfg.cooldownMs)) return false;
  return true;
}

function logCompaction(paneId: string, pct: number, ctx: PaneContext): void {
  try {
    mkdirSync(dirname(LOG_PATH), { recursive: true });
    const record = {
      at: new Date().toISOString(),
      label: `agy auto-compact (${paneId})`,
      tokensBefore: ctx.tokens,
      tokensAfter: null,
      contextWindow: ctx.window ?? 1,
      percent: Math.round(pct),
    };
    appendFileSync(LOG_PATH, `${JSON.stringify(record)}\n`);
  } catch {
    // Telemetry only: a read-only state dir must not break compaction.
  }
}

export class AgyAutocompactWatch {
  private readonly sent = new Map<string, { key: string; at: number }>();
  private readonly inflight = new Set<string>();

  constructor(
    private readonly gather: () => Promise<AgyCandidate[]> = () => paneSnapshot() as Promise<AgyCandidate[]>,
    private readonly readState: (cwd: string) => AgyTranscriptState | null = readAgyTranscriptState,
    private readonly sendCompact: (paneId: string) => Promise<{ ok: boolean; error?: string }> = compactContext,
    private readonly config: () => AgyAutocompactConfig = loadAgyAutocompactConfig,
    private readonly now: () => number = Date.now,
    private readonly onLog: (paneId: string, pct: number, ctx: PaneContext) => void = logCompaction,
  ) {}

  async check(): Promise<number> {
    const cfg = this.config();
    if (!cfg.enabled) return 0;
    const panes = await this.gather();
    const live = new Set(panes.map((p) => p.paneId));
    for (const id of this.sent.keys()) if (!live.has(id)) this.sent.delete(id);

    const now = this.now();
    let triggered = 0;
    for (const pane of panes) {
      if (pane.agent !== "agy" || this.inflight.has(pane.paneId)) continue;
      const state = this.readState(pane.cwd);
      if (!shouldAutoCompactAgy(pane, state, cfg, this.sent.get(pane.paneId), now)) continue;
      this.inflight.add(pane.paneId);
      try {
        const res = await this.sendCompact(pane.paneId);
        if (res.ok) {
          this.sent.set(pane.paneId, { key: state!.key, at: now });
          this.onLog(pane.paneId, agyContextPercent(pane.context)!, pane.context!);
          triggered++;
        }
      } finally {
        this.inflight.delete(pane.paneId);
      }
    }
    return triggered;
  }

  start(everyMs = CHECK_MS): void {
    setInterval(() => void this.check().catch((err: Error) => console.warn(`agy autocompact check failed: ${err.message}`)), everyMs).unref();
  }
}
