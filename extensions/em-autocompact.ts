/**
 * em-autocompact extension
 *
 * Proactively compacts context at two points pi's own auto-compaction
 * doesn't cover:
 *
 * 1. Session open — pi's core auto-compaction only checks its token
 *    budget mid-turn, against the *next* provider request (see
 *    `_checkCompaction` in agent-session.js). A session left bloated and
 *    resumed later therefore stays bloated until the user sends a first
 *    message. This checks usage right after the resumed session's
 *    history is loaded (`session_start`) and force-compacts immediately
 *    if already past a (low, aggressive) threshold, so a stale session
 *    opens lean instead of waiting for the user's first turn.
 *
 * 2. Mid-session — core's own trigger is a raw token budget
 *    (`contextTokens > contextWindow - reserveTokens`, see
 *    docs/compaction.md), not a percent, and it only fires right before
 *    the next request is sent. This adds a percent-based check on
 *    `turn_end`, keeping context under a lower, more conservative
 *    percent bound throughout a long session rather than only once
 *    core's own token budget is nearly exhausted. `turn_end` can fire
 *    while the run is still mid multi-step tool loop (`ctx.isIdle()`
 *    false — confirmed empirically, not just per docs) — the actual
 *    check is deferred via `setTimeout` so the handler returns
 *    immediately without blocking turn processing, and the deferred
 *    check re-verifies `isIdle()` once the run has actually settled.
 *    There's no dedicated "run fully settled" event in the installed
 *    runtime (`@oh-my-pi/pi-coding-agent`) to hook directly — its
 *    `ExtensionEvent` union has no `agent_settled` member, unlike the
 *    `@earendil-works/pi-coding-agent` types this file imports against,
 *    which is why an earlier `agent_settled`-based version registered
 *    without error but its handler silently never ran.
 *
 * Both are independent of pi's own `compaction.enabled`/`reserveTokens`/
 * `keepRecentTokens` settings and never interfere with core's own
 * mid-turn auto-compaction — they only add earlier, percent-based
 * force-compacts on top of it.
 *
 * A session with fewer than two completed user turns is skipped even
 * past the percent threshold: pi's compactor needs a turn boundary
 * before the current (last) turn to cut at, and errors with
 * ManualCompactionNoOpError — observed as an unhandled rejection that
 * crashes the process in print/RPC mode — when there's nothing earlier
 * to summarize. A single huge first turn can already be near/over the
 * percent threshold with nothing to cut, so this checks real history,
 * not just token count.
 *
 * Both hooks also only run with a UI attached (`ctx.hasUI`): print/RPC
 * invocations (`omp -p "..."`) dispatch their prompt immediately after
 * session_start, and calling compact() while that's in flight threw
 * AgentBusyError — reproduced repeatedly, crashing the process even with
 * an isIdle() guard (the race is inside compact()'s own async work, not
 * just the initial check). Headless invocations always provide a
 * message anyway, so core's own pre-send `_checkCompaction` already
 * covers them without this race. Interactive sessions have no such
 * queued prompt, so they're unaffected and get the proactive checks.
 *
 * A module-level `compacting` flag guards both hooks so a compact
 * triggered by one can't overlap with a compact triggered by the other.
 * A compaction's own summarization call can itself emit `turn_end`,
 * re-arming the mid-session check — harmless at realistic thresholds
 * since post-compaction usage (~`keepRecentTokens` / context window,
 * ~2% by default) sits well below both the 10% and 40% defaults, so the
 * next deferred check sees usage under threshold and stops.
 *
 * Activation:
 *   - On by default. Disable per-session with EM_AUTOCOMPACT=0.
 *   - Session-open threshold defaults to 10% of the context window;
 *     override with EM_AUTOCOMPACT_START_THRESHOLD (percent, 1-100).
 *   - Mid-session threshold defaults to 40% of the context window;
 *     override with EM_AUTOCOMPACT_THRESHOLD (percent, 1-100).
 */

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { appendFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

const DISABLED = process.env.EM_AUTOCOMPACT === "0";
const START_THRESHOLD_PERCENT = 10;
const MID_SESSION_THRESHOLD_PERCENT = 40;
export const MIN_USER_TURNS = 2;
/** Delay before re-checking idle state after turn_end (see header). */
const MID_SESSION_CHECK_DELAY_MS = 500;

export interface CompactionRecord {
  at: string;
  label: string;
  tokensBefore: number;
  tokensAfter: number | null;
  contextWindow: number;
}

/** One line for the notification and the log: what a compaction bought, so thresholds can be tuned from data. */
export function describeCompaction(r: CompactionRecord): string {
  const pct = (tokens: number) => `${((tokens / r.contextWindow) * 100).toFixed(0)}%`;
  const after = r.tokensAfter === null ? "?" : pct(r.tokensAfter);
  return `${r.label} compacted ${pct(r.tokensBefore)} → ${after} of context (${r.tokensBefore} → ${r.tokensAfter ?? "?"} tokens)`;
}

const LOG_PATH = join(process.env.XDG_STATE_HOME ?? join(homedir(), ".local", "state"), "em-pi", "compaction.jsonl");

function logCompaction(record: CompactionRecord): void {
  try {
    mkdirSync(dirname(LOG_PATH), { recursive: true });
    appendFileSync(LOG_PATH, `${JSON.stringify(record)}\n`);
  } catch {
    // Telemetry only: a read-only state dir must not break compaction.
  }
}

export function resolveThreshold(envVar: string, defaultPercent: number): number {
  const raw = process.env[envVar];
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 100 ? parsed : defaultPercent;
}

/** Whether the branch has a turn boundary before the current (last) turn. */
export function hasCutPoint(ctx: ExtensionContext): boolean {
  let userTurns = 0;
  for (const entry of ctx.sessionManager.getBranch()) {
    if (entry.type === "message" && entry.message.role === "user") {
      userTurns++;
      if (userTurns >= MIN_USER_TURNS) return true;
    }
  }
  return false;
}

export default function (pi: ExtensionAPI) {
  if (DISABLED) return;

  const startThreshold = resolveThreshold("EM_AUTOCOMPACT_START_THRESHOLD", START_THRESHOLD_PERCENT);
  const midSessionThreshold = resolveThreshold("EM_AUTOCOMPACT_THRESHOLD", MID_SESSION_THRESHOLD_PERCENT);
  // session_start also re-fires on extension /reload — only attempt the
  // proactive resume check once per process, never on a live reload.
  let startChecked = false;
  // Shared across both hooks so an in-flight compact from one can't overlap
  // with a trigger from the other.
  let compacting = false;

  function forceCompact(ctx: ExtensionContext, usagePercent: number, label: string) {
    compacting = true;
    ctx.ui.notify(`${label} at ${usagePercent.toFixed(0)}% context — auto-compacting`, "info");
    const before = ctx.getContextUsage();
    ctx.compact({
      onComplete: (result) => {
        compacting = false;
        const after = ctx.getContextUsage();
        const record: CompactionRecord = {
          at: new Date().toISOString(),
          label,
          tokensBefore: result?.tokensBefore ?? before?.tokens ?? 0,
          tokensAfter: after?.tokens ?? null,
          contextWindow: after?.contextWindow ?? before?.contextWindow ?? 1,
        };
        logCompaction(record);
        ctx.ui.notify(describeCompaction(record), "info");
      },
      onError: (error) => {
        compacting = false;
        console.error(`em-autocompact: auto-compact failed — ${error.message}`);
        ctx.ui.notify(`Auto-compact failed: ${error.message}`, "error");
      },
    });
  }

  function checkAndCompact(ctx: ExtensionContext, threshold: number, label: string) {
    if (compacting || !ctx.hasUI || !ctx.isIdle()) return;
    const usage = ctx.getContextUsage();
    if (!usage || usage.percent === null) return;
    if (usage.percent < threshold || !hasCutPoint(ctx)) return;

    forceCompact(ctx, usage.percent, label);
  }

  pi.on("session_start", async (_event, ctx) => {
    if (startChecked) return;
    startChecked = true;

    try {
      checkAndCompact(ctx, startThreshold, "Resumed session");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`em-autocompact: resume check failed — ${message}`);
    }
  });

  pi.on("turn_end", (_event, ctx) => {
    setTimeout(() => {
      try {
        checkAndCompact(ctx, midSessionThreshold, "Session");
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error(`em-autocompact: mid-session check failed — ${message}`);
      }
    }, MID_SESSION_CHECK_DELAY_MS);
  });
}
