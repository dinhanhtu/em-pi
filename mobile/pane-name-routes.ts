// POST /api/panes/<id>/name {name: string | null}: gives the pane a name of up to 40 characters, or clears it (null or empty). The list and the pane say it.

import { PANE_ID_RE } from "./agents.ts";
import { requireWrite } from "./auth.ts";
import { MAX_NAME, MAX_PANE_NAMES, cleanName, paneNames } from "./pane-names.ts";
import { paneKey } from "./pane-pins.ts";
import { listPanes } from "./panes.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handlePaneName(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/name$/);
  if (!m || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const body = (await req.json().catch(() => null)) as { name?: unknown } | null;
  const name = cleanName(body?.name);
  if (name === undefined) return fail(400, `A name is up to ${MAX_NAME} characters of plain text.`);
  const panes = await listPanes();
  const pane = panes.find((p) => p.paneId === paneId);
  if (!pane) return fail(404, "Pane no longer exists.");
  const ok = paneNames().set(paneKey(pane), name, new Set(panes.map(paneKey)));
  return ok ? Response.json({ ok: true, name }) : fail(409, `At most ${MAX_PANE_NAMES} panes can have a name: clear some first.`);
}
