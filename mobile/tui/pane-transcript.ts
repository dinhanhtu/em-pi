// An open pane's conversation as a transcript: the phone opens an agent pane on its transcript (peek.ts), and a rex `rx:`
// pane has no terminal to attach to, so the captured screen is only its last 80 lines. The server names the pane's session
// and the text client reads it like any session page.

import type { Api } from "./api.ts";

export interface PaneSession {
  id: string;
  project?: string;
  agent?: string;
}

/** The session the pane's agent is in, or the server's reason there is none (a shell pane, or one whose agent we cannot read). */
export async function paneSession(api: Api, paneId: string): Promise<PaneSession | { note: string }> {
  const r = await api.get<PaneSession>(`/api/panes/${encodeURIComponent(paneId)}/session`).catch((err: Error) => err);
  if (r instanceof Error) return { note: r.message };
  return r.id ? r : { note: "This pane has no session to read." };
}