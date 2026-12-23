// "Compact context" in the text client: the phone's button under a pane's meter, as a `C` key in an open pane. The server types
// `/compact` only into an idle agent, so a working one is waited out as the phone does (idleRetry.ts), after asking first.

import { whenIdle, type Retry } from "../web/src/idleRetry.ts";
import type { Api } from "./api.ts";

/** The agents the server can compact (compact.ts). */
export const compactAgent = (agent: string | null): boolean => agent === "omp" || agent === "claude" || agent === "agy";

export const compactAsk = "Compact this pane's context? /compact is typed once the agent is idle (y/n)";

export const compactWaiting = "The agent is working: /compact is typed when it is idle. Leave the pane to cancel.";

/** Posts the compaction, retrying while the agent is busy; "done", "stopped" or "gave up" (ten minutes busy). A refusal is thrown. */
export function compactPane(api: Api, paneId: string, o: Retry): ReturnType<typeof whenIdle> {
  return whenIdle(() => api.post(`/api/panes/${encodeURIComponent(paneId)}/compact`, {}), o);
}
