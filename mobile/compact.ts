// POST /api/panes/:id/compact: types `/compact` into an idle omp, Claude Code or agy pane, which summarises the conversation to
// free its context. The same line a person would type; the dashboard asks first.

import { PANE_ID_RE } from "./agents.ts";
import { isAuthed } from "./auth.ts";
import { notIdle } from "./idle-gate.ts";
import { resolve, sendText, type Failure } from "./screen.ts";

export async function compactContext(paneId: string): Promise<{ ok: true } | Failure> {
  const r = await resolve(paneId);
  if ("ok" in r) return r;
  if (r.agent !== "omp" && r.agent !== "claude" && r.agent !== "agy") {
    return { ok: false, error: "Only an omp, Claude Code or agy pane can compact its context.", status: 403 };
  }
  const busy = await notIdle(r);
  return busy ?? sendText(paneId, "/compact");
}

export async function handleCompact(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/compact$/);
  if (!m || req.method !== "POST") return null;
  if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return Response.json({ ok: false, error: "Bad pane id." }, { status: 400 });
  const done = await compactContext(paneId);
  return done.ok ? Response.json({ ok: true }) : Response.json({ ok: false, error: done.error }, { status: done.status });
}
