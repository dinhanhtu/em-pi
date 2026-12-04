// GET  /api/panes/<id>/git                       -> {repo: {root, name, branch, head, upstream, ahead, behind, files} | null}
// GET  /api/panes/<id>/git/branches              -> {branches: [{name, current, upstream}]}
// GET  /api/panes/<id>/git/diff?path=&staged=1   -> {diff, truncated}
// POST /api/panes/<id>/git {action, paths? | branch?}: stage, unstage, stage-all, unstage-all, commit {message}, switch, create.
//   commit answers {ok, commit: "<short hash>"}.
// The repository is the one the pane's project is in; the browser never names a directory.

import { basename } from "node:path";
import { PANE_ID_RE } from "./agents.ts";
import { isAuthed, requireWrite } from "./auth.ts";
import { applyAction, fileDiff, listBranches, parseAction, readStatus, repoRoot } from "./git-ops.ts";
import { projectCwd } from "./pane-session.ts";
import { resolve } from "./screen.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleGit(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/git(?:\/(branches|diff))?$/);
  if (!m) return null;
  const sub = m[2];
  const write = req.method === "POST";
  if (write ? sub !== undefined : req.method !== "GET") return null;
  if (write) {
    const denied = requireWrite(req, token);
    if (denied) return denied;
  } else if (!isAuthed(req, token)) return fail(401, "unauthorized");

  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const r = await resolve(paneId);
  if ("ok" in r) return fail(r.status, r.error);
  const root = await repoRoot(await projectCwd(r.pane, r.target));
  if (!root) return write || sub ? fail(404, "This pane is not in a git repository.") : Response.json({ ok: true, repo: null });

  if (write) {
    const action = parseAction(await req.json().catch(() => null));
    if (typeof action === "string") return fail(400, action);
    const done = await applyAction(root, action);
    return done.ok ? Response.json(done) : fail(done.status, done.error);
  }
  if (sub === "branches") return Response.json({ ok: true, branches: await listBranches(root) });
  const status = await readStatus(root);
  if (!status) return fail(502, "Could not read the repository.");
  if (sub === "diff") {
    const d = await fileDiff(root, status, url.searchParams.get("path") ?? "", url.searchParams.get("staged") === "1");
    return d.ok ? Response.json(d) : fail(404, d.error);
  }
  return Response.json({ ok: true, repo: { root, name: basename(root), ...status } });
}
