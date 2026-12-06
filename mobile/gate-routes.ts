// GET  /api/gates           -> {ok:true, gates:[...open first, then 10 recent answered/expired]}
// POST /api/gates/:id/answer {selected:string[]} -> {ok:true, gate} | {ok:false, error}
// Write requires the dashboard token; read requires auth.

import { isAuthed, requireWrite } from "./auth.ts";
import { answerGate, listGates, tickRoutine } from "./gates.ts";

const ID_RE = /^[A-Za-z0-9._@:-]{1,120}$/;

export async function handleGates(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname === "/api/gates" && req.method === "GET") {
    if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    return Response.json({ ok: true, gates: listGates() });
  }

  const m = url.pathname.match(/^\/api\/gates\/([^/]+)\/answer$/);
  if (m && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;

    const id = decodeURIComponent(m[1]!);
    if (!ID_RE.test(id)) return Response.json({ ok: false, error: "bad gate id" }, { status: 400 });

    const body = await req.json().catch(() => null) as { selected?: unknown } | null;
    if (!Array.isArray(body?.selected)) return Response.json({ ok: false, error: "selected must be an array" }, { status: 400 });

    const result = answerGate(id, body.selected as string[], "phone");
    if (!result.ok) return Response.json({ ok: false, error: result.error }, { status: result.status });

    // best-effort: let the routine engine know an answer arrived
    tickRoutine(result.gate.routine);
    return Response.json({ ok: true, gate: result.gate });
  }

  return null;
}
