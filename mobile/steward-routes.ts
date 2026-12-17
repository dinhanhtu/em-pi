// POST /api/steward {ask?, focus?, model?} -> {id}: the same for all agent panes at once.
// POST /api/panes/<id>/steward {ask?, focus?, model?} -> {id}: starts a report on the pane, or an answer to `ask`.
// GET /api/steward/<id> -> {state: "working" | "done" | "failed", text?, sends?, opens?, error?, model}: the phone polls it.
// `opens` names the projects the question named that have no agent open: the phone offers to open each on a tap.
// GET/POST /api/steward-notify {on, model, focus}: whether notifications are written in the steward's words (steward-notify.ts).
// It costs a model call, so it needs write access; it sends nothing to the pane.

import { PANE_ID_RE } from "./agents.ts";
import { isAuthed, requireWrite } from "./auth.ts";
import { startJob, startSteward, stewardState } from "./steward.ts";
import { takeSends } from "./steward-sends.ts";
import { deskPrompt, gatherDesk } from "./steward-desk.ts";
import { gatherFacts } from "./steward-facts.ts";
import { notifyStore } from "./steward-notify.ts";
import { MODEL_RE } from "./routine-models.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

export async function handleSteward(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const job = url.pathname.match(/^\/api\/steward\/([\w-]{1,64})$/);
  if (job && req.method === "GET") {
    if (!isAuthed(req, token)) return fail(401, "unauthorized");
    const j = stewardState(job[1]!);
    return j ? Response.json({ ok: true, state: j.state, text: j.text, sends: j.sends, opens: j.opens, error: j.error, model: j.model }) : fail(404, "No such report: it may have expired.");
  }
  if (url.pathname === "/api/steward-notify") {
    if (req.method === "GET") return isAuthed(req, token) ? Response.json({ ok: true, ...notifyStore().get() }) : fail(401, "unauthorized");
    if (req.method !== "POST") return null;
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const b = (await req.json().catch(() => null)) as { on?: unknown; model?: unknown; focus?: unknown } | null;
    const model = text(b?.model);
    if (typeof b?.on !== "boolean" || (model && !MODEL_RE.test(model)) || text(b?.focus).length > 300) return fail(400, "Say whether to turn it on, with a model name omp knows and a focus up to 300 characters.");
    notifyStore().set({ on: b.on, model, focus: text(b?.focus) });
    return Response.json({ ok: true, ...notifyStore().get() });
  }
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/steward$/);
  const desk = url.pathname === "/api/steward";
  if (!(m || desk) || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as { ask?: unknown; focus?: unknown; model?: unknown } | null;
  const brief = { ask: text(body?.ask), focus: text(body?.focus) };
  const model = text(body?.model) || null;
  if (desk) {
    const { panes, hidden, closed, named } = await gatherDesk(brief.ask);
    const started = startJob("all", deskPrompt(panes, brief, hidden, closed), brief, model, (raw) => ({ ...takeSends(raw, panes, named), opens: closed.map((c) => c.name) }));
    return started.ok ? Response.json({ ok: true, id: started.id }) : fail(started.status, started.error);
  }
  const paneId = decodeURIComponent(m![1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const g = await gatherFacts(paneId);
  if (!g.ok) return fail(g.status, g.error);
  const started = startSteward(paneId, g.facts, brief, model);
  return started.ok ? Response.json({ ok: true, id: started.id }) : fail(started.status, started.error);
}
