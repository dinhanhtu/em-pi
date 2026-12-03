// Session transcript routes (contracts EPI-STR-CT-001, EPI-AGY-CT-001).
// Transcripts contain whatever the agent saw, secrets included; a configured token is required.

import { PANE_ID_RE } from "./agents.ts";
import { agyCwdForPane, agyDir, agySessForCwd, findAgyConversation, listAgySessions, transcriptPath } from "./agy-sessions.ts";
import { parseAgyLine } from "./agy-transcript.ts";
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
    const limit = num(url.searchParams.get("limit")) ?? 60;
    const agentFilter = url.searchParams.get("agent");
    const [omp, agy] = await Promise.all([
      agentFilter === "agy" ? [] : listSessions(limit),
      agentFilter === "omp" ? [] : listAgySessions(limit),
    ]);
    const ompMapped = omp.map(({ file: _, ...s }) => ({ ...s, agent: "omp" as const }));
    const merged = [...ompMapped, ...agy].sort((a, b) => b.updated - a.updated).slice(0, limit);
    return Response.json({ ok: true, sessions: merged });
  }

  if (paneMatch) {
    const paneId = decodeURIComponent(paneMatch[1]!);
    if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
    const panes = await listPanes();
    const pane = panes.find((p) => p.paneId === paneId);
    if (!pane) return fail(404, "Pane no longer exists.");

    // Try omp first.
    const target = (await resolveOmpTargets(panes)).get(paneId);
    if (target) {
      const info = await sessionForPane(pane, target);
      return info
        ? Response.json({ ok: true, id: info.id, project: info.project, agent: "omp" })
        : fail(404, "No session found.");
    }

    // Try agy: find the agy process cwd, then match to the session list.
    const cwd = await agyCwdForPane(pane);
    const sessions = listAgySessions(200, agyDir());
    const sess = agySessForCwd(sessions, cwd);
    return sess
      ? Response.json({ ok: true, id: sess.id, project: sess.project, agent: "agy" })
      : fail(404, "This pane is not running omp or agy.");
  }

  // /api/sessions/:id — omp first, then agy.
  const rawId = decodeURIComponent(idMatch![1]!);
  const ompFile = findSessionFile(rawId);
  if (ompFile) {
    const head = await readHeader({ file: ompFile, mtime: 0, size: 0 });
    const page = await readPage(ompFile, num(url.searchParams.get("before")), num(url.searchParams.get("limit")));
    return Response.json({ ok: true, agent: "omp", project: head?.project ?? "", title: head?.title ?? "", ...page });
  }

  const agySession = findAgyConversation(rawId);
  if (!agySession) return fail(404, "Session not found.");
  const tp = transcriptPath(agyDir(), rawId);
  const page = await readPage(tp, num(url.searchParams.get("before")), num(url.searchParams.get("limit")), parseAgyLine);
  return Response.json({ ok: true, agent: "agy", project: agySession.project, title: agySession.title, ...page });
}
