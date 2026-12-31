// GET /api/panes/<id>/ghost -> {ghost: string | null}: the next message omp or Claude Code suggests in its empty input box.

import { PANE_ID_RE } from "./agents.ts";
import { agyHints } from "./agy-hints.ts";
import { isAuthed } from "./auth.ts";
import { ghostIn, latestOffer } from "./ghost.ts";
import { sessionForPane } from "./pane-session.ts";
import { resolve } from "./screen.ts";
import { capturePane, cursorOf } from "./panes.ts";
import { paneSnapshot } from "./snapshot.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleGhost(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/ghost$/);
  if (!m || req.method !== "GET") return null;
  if (!isAuthed(req, token)) return fail(401, "unauthorized");
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const r = await resolve(paneId);
  if ("ok" in r) return fail(r.status, r.error);
  if (r.agent === "agy") {
    const snap = (await paneSnapshot()).find((p) => p.paneId === paneId);
    const { ghost, recap } = agyHints.getOrQueue(paneId, r.pane.cwd, snap?.busy ?? false);
    return Response.json({ ok: true, ghost, recap });
  }
  const agent = r.agent === "omp" || r.agent === "claude" ? r.agent : null;
  // A nested pane (omp inside an nvim terminal) has no cursor to read, and without it a draft cannot be told from a suggestion.
  if (!agent || r.target?.kind === "nested") return Response.json({ ok: true, ghost: null });
  const [screen, at] = await Promise.all([capturePane(paneId, 0), cursorOf(paneId)]);
  if (!at) return Response.json({ ok: true, ghost: null });
  const { x, y } = at;
  const file = agent === "omp" && r.target ? (await sessionForPane(r.pane, r.target))?.file : undefined;
  const stored = file ? latestOffer(file) : null;
  return Response.json({ ok: true, ghost: ghostIn(agent, screen, { x, y }, stored) });
}
