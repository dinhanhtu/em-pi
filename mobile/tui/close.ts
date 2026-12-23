// Ending a pane from the text client, as the phone's pane card does: Close for a pane that runs an agent (POST /api/panes/:id/close),
// Remove for one that does not (POST /api/panes/:id/remove), so a shell opened in rex can be taken down too. The server ends a rex
// block by stopping it, which is why the phone and this client need no rex special case here.

import { paneGone, paneTitle } from "../web/src/logic.ts";
import type { Pane } from "../web/src/types.ts";
import type { Api } from "./api.ts";

/** The confirmation line: the phone words Close and Remove just so; null when no pane is selected. */
export const closePrompt = (p: Pane | undefined): string | null => (!p ? null : p.agent ? `Close ${p.agent}? It is stopped. (y/n)` : `Remove ${paneTitle(p)}? Whatever runs in it is stopped. (y/n)`);

/** What to tell the person once the server has answered: a closed pane also leaves the list, a closed agent leaves its shell. */
export async function closeAgent(api: Api, p: Pane): Promise<string> {
  const r = await api.post<{ paneClosed?: boolean }>(`/api/panes/${encodeURIComponent(p.paneId)}/close`);
  return r?.paneClosed ? `Closed ${p.agent} and its pane.` : `Closed ${p.agent}.`;
}

/** A pane that is already gone is what Remove was after, as on the phone; any other failure is the caller's to show. */
export async function removePane(api: Api, p: Pane): Promise<string> {
  try {
    await api.post(`/api/panes/${encodeURIComponent(p.paneId)}/remove`);
  } catch (err) {
    if (!paneGone((err as Error).message)) throw err;
  }
  return `Removed ${paneTitle(p)}.`;
}
