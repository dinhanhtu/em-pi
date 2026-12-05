// POST /api/panes/<id>/watch {on: boolean}: asks for one notification when this pane's current run ends, whatever the device's
// "finished" setting or a mute says. It is used up by that notification (or lapses after 12 hours); on: false cancels it.

import { PANE_ID_RE } from "./agents.ts";
import { requireWrite } from "./auth.ts";
import { paneWatches, WATCH_MINUTES } from "./pane-watches.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handlePaneWatch(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/watch$/);
  if (!m || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const on = ((await req.json().catch(() => null)) as { on?: unknown } | null)?.on;
  if (typeof on !== "boolean") return fail(400, "Say whether to watch.");
  paneWatches().set(paneId, on ? WATCH_MINUTES : 0);
  return Response.json({ ok: true, watching: on });
}
