// GET  /api/panes/<id>/approval -> {approval: {id, tool, detail, options} | null}: the "Allow tool" dialog an omp pane is showing.
// POST /api/panes/<id>/approval {id, choice: "approve" | "deny" | <row number>}: answers it. The tap may come from a
// notification minutes old, so the dialog on screen must still be the one the id names (same tool, same thing to run)
// before a key is sent; otherwise a stray approve could land on a different command.

import { PANE_ID_RE } from "./agents.ts";
import { APPROVAL_AGENTS, approvalKeys } from "./approval.ts";
import { approvalOf, DEEP_LINES } from "./approval-deep.ts";
import { isAuthed, requireWrite } from "./auth.ts";
import { look, press } from "./pane-press.ts";
import { resolve } from "./screen.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });
const LINES = 60;

export async function handleApproval(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/approval$/);
  if (!m || (req.method !== "GET" && req.method !== "POST")) return null;
  const write = req.method === "POST";
  const denied = write ? requireWrite(req, token) : isAuthed(req, token) ? null : fail(401, "unauthorized");
  if (denied) return denied;
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const r = await resolve(paneId);
  if ("ok" in r) return fail(r.status, r.error);
  if (!APPROVAL_AGENTS.has(r.agent ?? "")) return write ? fail(403, "Only omp, Claude Code, Gemini and opencode panes have approval dialogs here.") : Response.json({ ok: true, approval: null });
  const approval = await approvalOf(await look(r, LINES), () => look(r, DEEP_LINES));
  if (!write) return Response.json({ ok: true, approval });

  const body = (await req.json().catch(() => null)) as { id?: unknown; choice?: unknown } | null;
  if (!approval || approval.id !== body?.id) return fail(409, "That approval is no longer on screen.");
  const keys = approvalKeys(approval, body?.choice);
  if (!keys) return fail(400, "No such choice.");
  return (await press(r, keys)) ? Response.json({ ok: true }) : fail(502, "Delivery to nvim terminal failed.");
}
