/**
 * em-autocompact extension
 *
 * Proactively compacts a resumed session's context as soon as it loads.
 *
 * Pi's core auto-compaction only checks the threshold mid-turn, against the
 * *next* provider request (see `_checkCompaction` in agent-session.js). A
 * session left near/over that threshold and resumed later therefore stays
 * bloated until the user sends a first message — the check-then-compact
 * only runs once that message is about to be sent. This extension closes
 * that gap: it reads context usage right after the resumed session's
 * history is loaded (`session_start`, which fires once extensions are
 * bound and `ctx.getContextUsage()` can already see the full history) and
 * force-compacts immediately if it's already past a threshold, so a stale
 * session opens lean instead of waiting for the user's first turn.
 *
 * This is independent of pi's own `compaction.enabled`/`thresholdPercent`
 * settings (not exposed to extensions) — it only ever fires once per
 * process, at startup, and never interferes with core's own mid-turn
 * auto-compaction.
 *
 * A session with fewer than two completed user turns is skipped even past
 * the percent threshold: pi's compactor needs a turn boundary before the
 * current (last) turn to cut at, and errors with ManualCompactionNoOpError
 * — observed as an unhandled rejection that crashes the process in
 * print/RPC mode — when there's nothing earlier to summarize. A single
 * huge first turn can already be near/over the percent threshold with
 * nothing to cut, so this checks real history, not just token count.
 *
 * Also only runs with a UI attached (`ctx.hasUI`): print/RPC invocations
 * (`omp -p "..."`) dispatch their prompt immediately after session_start,
 * and calling compact() while that's in flight threw AgentBusyError —
 * reproduced repeatedly, crashing the process even with an isIdle() guard
 * (the race is inside compact()'s own async work, not just the initial
 * check). Headless invocations always provide a message anyway, so core's
 * own pre-send `_checkCompaction` (using the resumed session's last stored
 * usage) already covers them without this race. Interactive resumes have
 * no such queued prompt, so they're unaffected and get the proactive check.
 *
 * Activation:
 *   - On by default. Disable per-session with EM_AUTOCOMPACT=0.
 *   - Force threshold defaults to 40% of the context window; override with
 *     EM_AUTOCOMPACT_THRESHOLD (percent, 1-100).
 */

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

const DISABLED = process.env.EM_AUTOCOMPACT === "0";
const DEFAULT_THRESHOLD_PERCENT = 40;
const MIN_USER_TURNS = 2;

function resolveThreshold(): number {
  const raw = process.env.EM_AUTOCOMPACT_THRESHOLD;
  const parsed = raw ? Number(raw) : NaN;
  return Number.isFinite(parsed) && parsed > 0 && parsed <= 100 ? parsed : DEFAULT_THRESHOLD_PERCENT;
}

/** Whether the branch has a turn boundary before the current (last) turn. */
function hasCutPoint(ctx: ExtensionContext): boolean {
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

  const threshold = resolveThreshold();
  // session_start also re-fires on extension /reload — only attempt the
  // proactive resume check once per process, never on a live reload.
  let checked = false;

  pi.on("session_start", async (_event, ctx) => {
    if (checked) return;
    checked = true;

    try {
      if (!ctx.hasUI || !ctx.isIdle()) return;
      const usage = ctx.getContextUsage();
      if (!usage || usage.percent === null) return;
      if (usage.percent < threshold || !hasCutPoint(ctx)) return;

      if (ctx.hasUI) {
        ctx.ui.notify(`Resumed session at ${usage.percent.toFixed(0)}% context — auto-compacting`, "info");
      }
      ctx.compact({
        onError: (error) => {
          console.error(`em-autocompact: auto-compact on resume failed — ${error.message}`);
          if (ctx.hasUI) {
            ctx.ui.notify(`Auto-compact on resume failed: ${error.message}`, "error");
          }
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`em-autocompact: resume check failed — ${message}`);
    }
  });
}
