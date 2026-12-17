// POST /api/sessions/:id/resume opens the session in a new rex window (tmux without rex) ({paneId, agent, cwd}). Needs the write token.

import { requireWrite } from "./auth.ts";
import { forgetOpenSessions } from "./open-sessions.ts";
import { pickSession } from "./projects.ts";
import { resumeSession } from "./resume-session.ts";

export async function handleResume(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/sessions\/([^/]+)\/resume$/);
  if (!m || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const { status, ...done } = { status: 200, ...(await resumeSession(decodeURIComponent(m[1]!), await pickSession())) };
  if (done.ok) forgetOpenSessions();
  return Response.json(done, { status: done.ok ? 200 : status });
}
