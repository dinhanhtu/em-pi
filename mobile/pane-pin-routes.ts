// POST /api/panes/<id>/pin {pinned: boolean}: keeps the pane at the top of the pane list (or lets it go back). The list says which panes are pinned.

import { PANE_ID_RE } from "./agents.ts";
import { requireWrite } from "./auth.ts";
import { MAX_PANE_PINS, paneKey, panePins } from "./pane-pins.ts";
import { listPanes } from "./panes.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handlePanePin(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/pin$/);
  if (!m || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const body = (await req.json().catch(() => null)) as { pinned?: unknown } | null;
  if (typeof body?.pinned !== "boolean") return fail(400, "Say whether to pin.");
  const panes = await listPanes();
  const pane = panes.find((p) => p.paneId === paneId);
  if (!pane) return fail(404, "Pane no longer exists.");
  const ok = panePins().set(paneKey(pane), body.pinned, new Set(panes.map(paneKey)));
  return ok ? Response.json({ ok: true }) : fail(409, `At most ${MAX_PANE_PINS} panes can be pinned: unpin some first.`);
}
