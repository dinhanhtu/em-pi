// GET  /api/os-notices        -> {notices: [{id, at, app, title, body, readAt}], unread}   newest first, up to 300 from the last two weeks
// POST /api/os-notices        {app, title, body, at?} -> {ok, added}: the PC's voice agent forwards one desktop notification (at: unix ms)
// POST /api/os-notices/read   {ids: string[], read?: boolean} -> {ok, changed}: marks those read (read false: unread again)
// POST /api/os-notices/clear  -> {ok, cleared}: drops the read ones. See os-notices.ts.

import { isAuthed, requireWrite } from "./auth.ts";
import { osNotices, type NoticeInput, type OsNoticeLog } from "./os-notices.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleOsNotices(req: Request, url: URL, token: string | null, log: OsNoticeLog = osNotices()): Promise<Response | null> {
  if (!url.pathname.startsWith("/api/os-notices")) return null;
  if (url.pathname === "/api/os-notices" && req.method === "GET") {
    return isAuthed(req, token) ? Response.json({ ok: true, notices: log.list(), unread: log.unread() }) : fail(401, "unauthorized");
  }
  if (req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  if (url.pathname === "/api/os-notices/clear") return Response.json({ ok: true, cleared: log.clearRead() });
  const body = (await req.json().catch(() => ({}))) as NoticeInput & { ids?: unknown; read?: unknown };
  if (url.pathname === "/api/os-notices") return Response.json({ ok: true, added: log.add(body) !== null });
  if (url.pathname === "/api/os-notices/read") {
    if (!Array.isArray(body.ids) || !body.ids.every((i) => typeof i === "string")) return fail(400, "ids must be a list of notice ids");
    return Response.json({ ok: true, changed: log.mark(body.ids, body.read !== false) });
  }
  return null;
}
