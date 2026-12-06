// GET  /api/routines                    -> {ok:true, runs:[latest run per routine], known:[routines defined], bad:[files that failed to load]}
// POST /api/routines/:name/run|retry|stop|pause|resume {hold?:"12h"|"1d"|"7d"} -> {ok:true} (starts `em routine ...` in the background)
// Starting needs the dashboard token; reading needs auth.

import { isAuthed, requireWrite } from "./auth.ts";
import { forgetKnownRoutines, knownRoutines } from "./routine-known.ts";
import { type Action, listRoutineRuns, startRoutine } from "./routine-runs.ts";

export async function handleRoutines(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname === "/api/routines" && req.method === "GET") {
    if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    const known = await knownRoutines();
    return Response.json({ ok: true, runs: listRoutineRuns(), known: known.routines, bad: known.errors });
  }
  const m = url.pathname.match(/^\/api\/routines\/([^/]+)\/(run|retry|stop|pause|resume)$/);
  if (m && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const body = m[2] === "pause" ? await req.json().catch(() => null) as { hold?: unknown } | null : null;
    const hold = typeof body?.hold === "string" ? body.hold : undefined;
    const r = startRoutine(m[2] as Action, decodeURIComponent(m[1]!), hold);
    if (r.ok) forgetKnownRoutines(); // the card should show the change on its next look, not after the cache runs out
    return r.ok ? Response.json({ ok: true }) : Response.json({ ok: false, error: r.error }, { status: r.status });
  }
  return null;
}
