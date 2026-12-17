// GET /api/panes/<id>/git/subjects?prefix=&limit= -> {subjects: string[]}: recent commit subjects of the pane's repository that continue `prefix`, newest first.
// Empty when the pane is not in a repository. Like the rest of the git routes, the browser never names a directory.

import { PANE_ID_RE } from "./agents.ts";
import { isAuthed } from "./auth.ts";
import { matchSubjects, recentSubjects } from "./git-subjects.ts";
import { repoRoot } from "./git-ops.ts";
import { projectCwd } from "./pane-session.ts";
import { resolve } from "./screen.ts";

const MAX_LIMIT = 20;
const MAX_PREFIX = 300;

export async function handleGitSubjects(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/git\/subjects$/);
  if (!m || req.method !== "GET") return null;
  if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return Response.json({ ok: false, error: "Bad pane id." }, { status: 400 });
  const prefix = url.searchParams.get("prefix") ?? "";
  if (prefix.length > MAX_PREFIX) return Response.json({ ok: true, subjects: [] });
  const r = await resolve(paneId);
  if ("ok" in r) return Response.json({ ok: false, error: r.error }, { status: r.status });
  const root = await repoRoot(await projectCwd(r.pane, r.target));
  if (!root) return Response.json({ ok: true, subjects: [] });
  const asked = Number(url.searchParams.get("limit"));
  const limit = Number.isFinite(asked) && asked >= 1 ? Math.min(Math.floor(asked), MAX_LIMIT) : 5;
  return Response.json({ ok: true, subjects: matchSubjects(await recentSubjects(root), prefix, limit) });
}
