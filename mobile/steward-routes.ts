// POST /api/panes/<id>/steward {ask?, focus?, model?} -> {id}: starts a report on the pane, or an answer to `ask`.
// GET /api/steward/<id> -> {state: "working" | "done" | "failed", text?, error?, model}: the phone polls it.
// It costs a model call, so it needs write access; it sends nothing to the pane.

import { PANE_ID_RE } from "./agents.ts";
import { isAuthed, requireWrite } from "./auth.ts";
import { startSteward, stewardState } from "./steward.ts";
import { gatherFacts } from "./steward-facts.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

export async function handleSteward(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const job = url.pathname.match(/^\/api\/steward\/([\w-]{1,64})$/);
  if (job && req.method === "GET") {
    if (!isAuthed(req, token)) return fail(401, "unauthorized");
    const j = stewardState(job[1]!);
    return j ? Response.json({ ok: true, state: j.state, text: j.text, error: j.error, model: j.model }) : fail(404, "No such report: it may have expired.");
  }
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/steward$/);
  if (!m || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const body = (await req.json().catch(() => null)) as { ask?: unknown; focus?: unknown; model?: unknown } | null;
  const g = await gatherFacts(paneId);
  if (!g.ok) return fail(g.status, g.error);
  const model = text(body?.model) || null;
  const started = startSteward(paneId, g.facts, { ask: text(body?.ask), focus: text(body?.focus) }, model);
  return started.ok ? Response.json({ ok: true, id: started.id }) : fail(started.status, started.error);
}
