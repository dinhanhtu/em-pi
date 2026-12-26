// A pane at a plain shell prompt (a rex `rx:` block that has no agent yet is the usual one): the phone types into it through
// /api/panes/:id/termkey, because /send and /key are for agents and refuse any other pane. A command is one line; whether the pane's
// foreground program is a shell is the server's to say (409), so it never types into an editor or a running program.

import { MAX_LINE_CHARS } from "../agents.ts";
import type { Api } from "./api.ts";
import type { Pane } from "../web/src/types.ts";

/** The server's rule for a command, said before the draft is sent (its own refusal for these is only "key not offered"). */
export function lineRefusal(text: string): string | null {
  if (/[\x00-\x1f\x7f]/.test(text)) return "A command is one line: remove the line breaks and control characters.";
  return text.length > MAX_LINE_CHARS ? `A command is at most ${MAX_LINE_CHARS} characters.` : null;
}

/** True for a pane the list knows and shows no agent in: an unknown pane is left to the agent routes. */
export const isShellPane = (panes: Pane[], paneId: string): boolean => panes.some((p) => p.paneId === paneId && !p.agent);

/** Where a key goes: an agent pane's key route takes agent keys, a shell pane's takes terminal keys. */
export const keyRoute = (paneId: string, shell: boolean): string => `/api/panes/${encodeURIComponent(paneId)}/${shell ? "termkey" : "key"}`;

export async function runLine(api: Api, paneId: string, line: string): Promise<void> {
  await api.post(`/api/panes/${encodeURIComponent(paneId)}/termkey`, { line });
}
