// "Ask omp which account" in the text client: the phone's button under a pane's account strip, as a `D` key in an open omp pane.
// It types `/session pin active` into the pane (pinning the account omp already uses), so it only goes to an idle agent and a busy one is waited out as the phone does (idleRetry.ts).

import { whenIdle, type Retry } from "../web/src/idleRetry.ts";
import { timeAgo } from "../web/src/logic.ts";
import type { PaneAccount } from "../web/src/types.ts";
import type { Api } from "./api.ts";

export const detectWaiting = "The agent is working: omp is asked which account when it is idle. Leave the pane to cancel.";

/** Only an omp that has not published its account can be asked (the server leaves `canDetect` out for a rex pane: it has no terminal to type into). */
export function canAsk(acc: PaneAccount | null | undefined): boolean {
  return acc?.canDetect === true;
}

/** "Asked omp 3m ago: it pinned this account to the session." once it has answered; null before. */
export function detectedNote(acc: PaneAccount | null | undefined, now = Date.now()): string | null {
  return acc?.detectedAt ? `Asked omp ${timeAgo(acc.detectedAt, now)} ago: it pinned this account to the session.` : null;
}

/** Posts the question, retrying while the agent is busy; "done", "stopped" or "gave up" (ten minutes busy). A refusal is thrown. */
export function detectAccount(api: Api, paneId: string, o: Retry): Promise<"done" | "stopped" | "gave up"> {
  return whenIdle(() => api.post(`/api/panes/${encodeURIComponent(paneId)}/detect-account`, {}), o);
}
