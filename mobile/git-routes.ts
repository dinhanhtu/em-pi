// GET  /api/panes/<id>/git                       -> {repo: {root, name, branch, head, upstream, ahead, behind, files, remotes, author} | null}
// GET  /api/panes/<id>/git/branches              -> {branches: [{name, current, upstream}]}
// GET  /api/panes/<id>/git/diff?path=&staged=1   -> {diff, truncated}
// GET  /api/panes/<id>/git/log?skip=&limit=&q=&path=&since=&until=   -> {commits: [{hash, short, author, date, refs, subject}], more, capped?}   (current branch, newest first;
//   q: message or author contains it, any case; path: touched that file or folder; since/until: YYYY-MM-DD, inclusive)
// GET  /api/panes/<id>/git/commit?hash=          -> {commit: {..., body, files: [{path, from?, status}]}}
// GET  /api/panes/<id>/git/commit?hash=&path=    -> {diff, truncated}   (that file's change in the commit)
// GET  /api/panes/<id>/git/docs                  -> {docs: [path]}   (Markdown files and archify diagram pages git knows, git-docs.ts)
// GET  /api/panes/<id>/git/doc?path=             -> {text, truncated}   (one of them: Markdown at most 200 KB, a page whole up to 8 MB)
// POST /api/panes/<id>/git {action, paths? | branch?}: stage, unstage, stage-all, unstage-all, commit {message}, switch, create.
//   commit answers {ok, commit: "<short hash>"}.
// The repository is the one the pane's project is in; the browser never names a directory.

import { basename } from "node:path";
import { PANE_ID_RE } from "./agents.ts";
import { isAuthed, requireWrite } from "./auth.ts";
import { listDocs, readDoc } from "./git-docs.ts";
import { commitDetail, commitFileDiff, listLog } from "./git-log.ts";
import { parseLogFilter } from "./git-log-filter.ts";
import { applyAction, defaultAuthor, fileDiff, listBranches, listRemotes, parseAction, readStatus, repoRoot } from "./git-ops.ts";
import { projectCwd } from "./pane-session.ts";
import { resolve } from "./screen.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleGit(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/git(?:\/(branches|diff|log|commit|docs|doc))?$/);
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
  if (sub === "log") {
    const num = (k: string, fallback: number) => (/^\d{1,6}$/.test(url.searchParams.get(k) ?? "") ? Number(url.searchParams.get(k)) : fallback);
    const filter = parseLogFilter(url.searchParams);
    if (typeof filter === "string") return fail(400, filter);
    return Response.json({ ok: true, ...(await listLog(root, num("skip", 0), num("limit", 30), filter)) });
  }
  if (sub === "commit") {
    const hash = url.searchParams.get("hash") ?? "";
    const path = url.searchParams.get("path");
    if (path !== null) {
      const d = await commitFileDiff(root, hash, path);
      return d.ok ? Response.json(d) : fail(404, d.error);
    }
    const commit = await commitDetail(root, hash);
    return commit ? Response.json({ ok: true, commit }) : fail(404, "No such commit.");
  }
  if (sub === "docs") return Response.json({ ok: true, docs: await listDocs(root) });
  if (sub === "doc") {
    const d = await readDoc(root, url.searchParams.get("path") ?? "");
    return d.ok ? Response.json(d) : fail(d.status, d.error);
  }
  const [status, remotes, author] = await Promise.all([readStatus(root), sub === "diff" ? Promise.resolve([]) : listRemotes(root), sub === "diff" ? Promise.resolve(null) : defaultAuthor(root)]);
  if (!status) return fail(502, "Could not read the repository.");
  if (sub === "diff") {
    const d = await fileDiff(root, status, url.searchParams.get("path") ?? "", url.searchParams.get("staged") === "1");
    return d.ok ? Response.json(d) : fail(404, d.error);
  }
  return Response.json({ ok: true, repo: { root, name: basename(root), ...status, remotes, author } });
}
