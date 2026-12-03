// Session transcript routes (contract EPI-STR-CT-001). Transcripts contain
// whatever the agent saw, secrets included, so a configured token is required.

import { PANE_ID_RE } from "./agents.ts";
import { requireWrite } from "./auth.ts";
import { resolveOmpTargets } from "./detect.ts";
import { sessionForPane } from "./pane-session.ts";
import { findSessionFile, listSessions, readHeader } from "./sessions.ts";
import { listPanes } from "./tmux.ts";
import { readPage } from "./transcript.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });
const num = (v: string | null): number | undefined => (v !== null && /^\d+$/.test(v) ? Number(v) : undefined);

export async function handleSessions(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const path = url.pathname;
  if (req.method !== "GET") return null;
  const paneMatch = path.match(/^\/api\/panes\/([^/]+)\/session$/);
  const idMatch = path.match(/^\/api\/sessions\/([^/]+)$/);
  if (path !== "/api/sessions" && !paneMatch && !idMatch) return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;

  if (path === "/api/sessions") {
    const sessions = await listSessions(num(url.searchParams.get("limit")) ?? 60);
    return Response.json({ ok: true, sessions: sessions.map(({ file: _file, ...s }) => s) });
  }

  if (paneMatch) {
    const paneId = decodeURIComponent(paneMatch[1]!);
    if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
    const panes = await listPanes();
    const pane = panes.find((p) => p.paneId === paneId);
    if (!pane) return fail(404, "Pane no longer exists.");
    const target = (await resolveOmpTargets(panes)).get(paneId);
    if (!target) return fail(404, "This pane is not running omp.");
    const info = await sessionForPane(pane, target);
    return info ? Response.json({ ok: true, id: info.id, project: info.project }) : fail(404, "No session found.");
  }

  const file = findSessionFile(decodeURIComponent(idMatch![1]!));
  if (!file) return fail(404, "Session not found.");
  const head = await readHeader({ file, mtime: 0, size: 0 });
  const page = await readPage(file, num(url.searchParams.get("before")), num(url.searchParams.get("limit")));
  return Response.json({ ok: true, project: head?.project ?? "", title: head?.title ?? "", ...page });
}
