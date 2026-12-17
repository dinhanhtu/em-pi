// Closing the agent in a pane from the text client, as the phone's Close button does (POST /api/panes/:id/close). The server
// ends a rex block's agent by stopping the block, which is why the phone and this client need no rex special case here.

import type { Pane } from "../web/src/types.ts";
import type { Api } from "./api.ts";

/** The confirmation line, or null for a pane with no agent: the phone offers Close only on agent panes, and the server refuses the rest. */
export const closePrompt = (p: Pane | undefined): string | null => (p?.agent ? `Close ${p.agent}? It is stopped. (y/n)` : null);

/** What to tell the person once the server has answered: a closed pane also leaves the list, a closed agent leaves its shell. */
export async function closeAgent(api: Api, p: Pane): Promise<string> {
  const r = await api.post<{ paneClosed?: boolean }>(`/api/panes/${encodeURIComponent(p.paneId)}/close`);
  return r?.paneClosed ? `Closed ${p.agent} and its pane.` : `Closed ${p.agent}.`;
}
