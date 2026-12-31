// The status the pane list and the pane view both show: needs you, working or idle.

import { APPROVAL_AGENTS, parseApproval } from "./approval.ts";
import { confirmCutOff } from "./approval-deep.ts";
import { parseAgyAsk } from "./agy-ask.ts";
import { parseClaudeAsk } from "./claude-ask.ts";
import { statSync } from "node:fs";
import { ompTurn } from "./omp-turn.ts";
import { runStart } from "./omp-run-start.ts";
import { hasPendingAsk } from "./pending-ask.ts";
import { inferStatus, type PaneStatus } from "./status.ts";

/** `file` is the omp session log, when known: an open ask form there needs you whatever the screen shows. */
export function paneStatus(agent: string | null, captured: string, busy: boolean, file: string | null): PaneStatus {
  if (!agent) return "idle";
  const asking =
    (file !== null && hasPendingAsk(file)) ||
    (APPROVAL_AGENTS.has(agent) && (parseApproval(captured) !== null || confirmCutOff(captured))) ||
    (agent === "claude" && parseClaudeAsk(captured) !== null) ||
    (agent === "agy" && parseAgyAsk(captured) !== null);
  return inferStatus(captured, busy, asking);
}

/** Whether the agent is working. An omp's session log knows when its turn has ended; for it the log wins over the screen, which ticks even when idle. Other agents, and an omp whose log cannot be read, use `screenBusy`. */
export function agentBusy(agent: string | null, screenBusy: boolean, file: string | null, screen = ""): boolean {
  if (agent !== "omp" || file === null) return screenBusy;
  const turn = ompTurn(file);
  if (turn === "done") return waitingOnBackground(screen);
  return turn === null ? screenBusy : turn === "running";
}

/** omp's turn log says "done" while it waits for a background job or subagent; only its own status line says it is still going. Read near the bottom so an old line in scrollback does not count. */
function waitingOnBackground(screen: string): boolean {
  const tail = screen.split("\n").filter((l) => l.trim().length > 0).slice(-12);
  return tail.some((l) => /Waiting for (?:\d+ )?background jobs?/.test(l));
}

/** When the agent last did anything: for an omp, the last write to its log (its screen ticks, so it says nothing); otherwise when the output last changed. */
export function lastActivity(agent: string | null, file: string | null, screenSince: number | null): number | null {
  if (agent !== "omp" || file === null) return screenSince;
  try {
    return Math.round(statSync(file).mtimeMs);
  } catch {
    return screenSince;
  }
}

/** When the run that is going on began (ms), for an omp that is working and whose log reaches back to it; otherwise null. */
export function runningSince(agent: string | null, file: string | null, working: boolean): number | null {
  return agent === "omp" && file !== null && working ? runStart(file) : null;
}
