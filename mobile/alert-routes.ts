// GET  /api/alerts        -> {alerts: [{id, at, title, body, kind, paneId, view, held}]}   newest first, up to 100 from the last week
// POST /api/alerts/clear  -> {ok}: empties the list. See alert-log.ts.

import { isAuthed, requireWrite } from "./auth.ts";
import { alertLog, type AlertLog } from "./alert-log.ts";

export async function handleAlerts(req: Request, url: URL, token: string | null, log: AlertLog = alertLog()): Promise<Response | null> {
  if (url.pathname === "/api/alerts" && req.method === "GET") {
    return isAuthed(req, token) ? Response.json({ ok: true, alerts: log.list() }) : Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  if (url.pathname === "/api/alerts/clear" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    log.clear();
    return Response.json({ ok: true });
  }
  return null;
}
