// New session, Resume last and Restart in an open pane of the text client, as the phone's Session menu: `N`, `U` and `R`. Each ends the
// running agent, so each asks first. The server can end a rex block but not start the agent again, so an `rx:` pane is refused up front,
// as the phone hides these three there.

import { AGENT_ASK, type AgentAction } from "../web/src/agentAsk.ts";
import { rexPane } from "../web/src/logic.ts";
import type { Api } from "./api.ts";

export type Relaunch = Exclude<AgentAction, "close">;

export const RELAUNCH_KEYS: Record<string, Relaunch> = { N: "new", U: "resume", R: "restart" };

/** The confirmation line, or why the pane cannot be relaunched. */
export function relaunchAsk(paneId: string, agent: string | null, how: Relaunch): { ask: string } | { refuse: string } {
  if (!agent) return { refuse: "Only a pane running an agent can be restarted." };
  if (rexPane(paneId)) return { refuse: "A rex pane cannot start the agent again: close it (X) and open a new pane." };
  return { ask: `${AGENT_ASK[how](agent)} (y/n)` };
}

/** The pane's key hint for the three keys: a rex pane refuses them, so it does not advertise them, as the phone's Session menu there offers Close alone. */
export function relaunchHint(paneId: string): string {
  return rexPane(paneId) ? "" : " · N/U/R new/resume/restart";
}

export async function relaunchPane(api: Api, paneId: string, how: Relaunch): Promise<void> {
  await api.post(`/api/panes/${encodeURIComponent(paneId)}/${how}`, {});
}
