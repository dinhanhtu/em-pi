// POST /api/panes/<id>/mute {minutes: 0 | 60 | 480}: holds back that pane's "finished" and "looks idle" notifications for a while (0 lifts it). The pane list says until when.

import { PANE_ID_RE } from "./agents.ts";
import { requireWrite } from "./auth.ts";
import { MUTE_MINUTES, paneMutes } from "./pane-mutes.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handlePaneMute(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/mute$/);
  if (!m || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const body = (await req.json().catch(() => null)) as { minutes?: unknown } | null;
  const minutes = body?.minutes;
  if (typeof minutes !== "number" || (minutes !== 0 && !(MUTE_MINUTES as readonly number[]).includes(minutes))) return fail(400, `Minutes is 0 or one of ${MUTE_MINUTES.join(", ")}.`);
  paneMutes().set(paneId, minutes);
  return Response.json({ ok: true, mutedUntil: paneMutes().mutedUntil(paneId) });
}
