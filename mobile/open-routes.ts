// GET /api/sessions/open: the sessions that are open in a pane now ({sessions: [{id, paneId, agent, label}]}).

import { requireWrite } from "./auth.ts";
import { openSessions } from "./open-sessions.ts";

export async function handleOpen(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname !== "/api/sessions/open" || req.method !== "GET") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  return Response.json({ ok: true, sessions: await openSessions() });
}
