// POST /api/panes/<id>/watch {on: boolean}: asks for one notification when this pane's current run (an agent's, or a command's in a plain pane: command-watch.ts) ends, whatever the device's
// "finished" setting or a mute says. It is used up by that notification (or lapses after 12 hours); on: false cancels it.

import { PANE_ID_RE, agentOf, launchHost } from "./agents.ts";
import { requireWrite } from "./auth.ts";
import { paneWatches, WATCH_MINUTES } from "./pane-watches.ts";
import { listPanes } from "./panes.ts";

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
  if (on) {
    // At a bare shell prompt nothing is running, so the watch would fire at once.
    const pane = (await listPanes()).find((p) => p.paneId === paneId);
    if (pane && !agentOf(pane.command) && launchHost(pane.command) === "shell") return fail(409, "Nothing is running in this pane.");
  }
  paneWatches().set(paneId, on ? WATCH_MINUTES : 0);
  return Response.json({ ok: true, watching: on });
}
