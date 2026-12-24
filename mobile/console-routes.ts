// The Console view: commands run in the pane's project folder with their output kept, no terminal screen.
// The same routes exist under /api/projects/<name>/console for the global Console, which belongs to a project folder instead of a pane.
// GET  /api/panes/<id>/console               -> {cwd, runs: [{id, command, started, ended, exit, output (the end of it), shortened}]}  (newest first)
// POST /api/panes/<id>/console {command}     -> {run}
// GET  /api/panes/<id>/console/<run>         -> {run}   (all of its output the server kept)
// GET  /api/panes/<id>/console/<run>?download=1 -> the output as a plain-text attachment (no colour codes; a running run gives what it has printed so far)
// POST /api/panes/<id>/console/<run>/stop    -> {ok}
// POST /api/panes/<id>/console/<run>/pin {pinned:boolean} -> {ok}   (a pinned run survives Clear log; 429 past 5 pinned per folder)
// POST /api/panes/<id>/console/<run>/share   -> {share: {token, expires}}   (a finished run's output as a link anyone can open at /s/<token> for an hour; replaces the run's earlier link)
// DELETE /api/panes/<id>/console/<run>/share -> {ok}   (the link stops working)
// POST /api/panes/<id>/console/<run>/label {label:string} -> {ok}   (a name shown beside the command; "" removes it; 80 characters at most)
// POST /api/panes/<id>/console/<run>/input {line | eof:true | interrupt:true} -> {ok}   (an answer typed to the running command; 409 once it ended)
// DELETE /api/panes/<id>/console/<run>       -> {ok}   (a finished run; 409 while it runs)
// DELETE /api/panes/<id>/console             -> {ok}   (every finished run of the folder that is not pinned)
// GET  /api/panes/<id>/console/recent        -> {files: [{path, mtime, size}]}   (relative to cwd, newest first)
// POST /api/panes/<id>/console/upload?name=  raw body -> {path}   (a file to name in a command)
// The folder is the pane's project; the browser never names a directory.

import { statSync } from "node:fs";
import { basename, join } from "node:path";
import { PANE_ID_RE } from "./agents.ts";
import { isAuthed, requireWrite } from "./auth.ts";
import { MAX_FILE_BYTES, recentFiles, saveFile } from "./console-files.ts";
import { createLink, linkFor, revokeLinks } from "./console-share.ts";
import { clearRuns, findRun, labelRun, listRuns, markSeen, MAX_LABEL, MAX_PINNED, outputFileName, pendingRuns, pinRun, plainOutput, removeRun, startRun, summary } from "./console-runs.ts";
import { projectCwd } from "./pane-session.ts";
import { isProjectPath, projectPathIn, projectsRoot } from "./projects.ts";
import { resolve } from "./screen.ts";

const isDirectory = (path: string): boolean => {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
};
const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });
export const MAX_COMMAND_CHARS = 4000;
/** A run's id and what is done to it: `<id>/stop`, `<id>/input`, `<id>/pin`. */
const ACTION = /\/(stop|input|pin|share|label)$/;

export async function handleConsole(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/(panes|projects)\/([^/]+)\/console(?:\/(recent|upload|badge|[0-9a-f]{8}(?:\/(?:stop|input|pin|share|label))?))?$/);
  if (!m) return null;
  const sub = m[3];
  const remove = req.method === "DELETE";
  const write = req.method === "POST" || remove;
  if (!write && req.method !== "GET") return null;
  if (remove && sub !== undefined && !/^[0-9a-f]{8}(?:\/share)?$/.test(sub)) return null;
  if (!remove && write && (sub === "recent" || (sub !== undefined && sub !== "upload" && !ACTION.test(sub)))) return null;
  if (!write && (sub === "upload" || (sub !== undefined && ACTION.test(sub)))) return null;
  if (sub === "badge" && req.method !== "GET") return null;
  const denied = write ? requireWrite(req, token) : isAuthed(req, token) ? null : fail(401, "unauthorized");
  if (denied) return denied;

  const owner = decodeURIComponent(m[2]!);
  let cwd: string;
  let paneId = "";
  if (m[1] === "projects") {
    if (!isProjectPath(owner)) return fail(400, "Bad project name.");
    cwd = join(projectsRoot(), owner);
    if (!isDirectory(cwd)) return fail(404, "That project folder is gone.");
  } else {
    paneId = owner;
    if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
    const r = await resolve(paneId);
    if ("ok" in r) return fail(r.status, r.error);
    cwd = await projectCwd(r.pane, r.target);
  }

  if (!write) {
    if (sub === "recent") return Response.json({ ok: true, files: await recentFiles(cwd) });
    if (sub === "badge") return Response.json({ ok: true, pending: pendingRuns(cwd).length });
    if (sub) {
      const run = findRun(cwd, sub);
      if (!run) return fail(404, "That run is no longer kept.");
      if (url.searchParams.get("download") === "1") {
        return new Response(plainOutput(run), {
          headers: { "content-type": "text/plain; charset=utf-8", "content-disposition": `attachment; filename="${outputFileName(run.command)}"`, "cache-control": "no-store" },
        });
      }
      return Response.json({ ok: true, run: summary(run, true) });
    }
    // Reading the list is reading the results: clear the chip badge the Console view polls this for.
    const listed = listRuns(cwd).map((x) => ({ ...summary(x), share: linkFor(cwd, x.id) }));
    markSeen(cwd);
    return Response.json({ ok: true, cwd, project: projectPathIn(projectsRoot(), cwd), runs: listed });
  }
  if (remove) {
    if (!sub) return clearRuns(cwd), Response.json({ ok: true });
    if (sub.endsWith("/share")) return revokeLinks(cwd, sub.slice(0, 8)) > 0 ? Response.json({ ok: true }) : fail(404, "That run has no link.");
    if (findRun(cwd, sub)?.ended === null) return fail(409, "That command is still running: stop it first.");
    return removeRun(cwd, sub) ? Response.json({ ok: true }) : fail(404, "That run is no longer kept.");
  }
  if (sub === "upload") {
    if (Number(req.headers.get("content-length") ?? 0) > MAX_FILE_BYTES) return fail(413, "File is too large (50 MB at most).");
    const bytes = new Uint8Array(await req.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_FILE_BYTES) return fail(413, "File must be 1 byte to 50 MB.");
    return Response.json({ ok: true, path: await saveFile(basename(url.searchParams.get("name") ?? "file"), bytes) });
  }
  if (sub) {
    const run = findRun(cwd, sub.slice(0, 8));
    if (!run) return fail(404, "That run is no longer kept.");
    if (sub.endsWith("/share")) {
      if (run.ended === null) return fail(409, "Share it once the command has finished.");
      if (!plainOutput(run).trim()) return fail(400, "There is no output to share.");
      const link = createLink(run, outputFileName(run.command));
      return Response.json({ ok: true, share: { token: link.token, expires: link.expires } });
    }
    if (sub.endsWith("/label")) {
      const typed = (await req.json().catch(() => null)) as { label?: unknown } | null;
      const label = typeof typed?.label === "string" ? typed.label.trim() : null;
      if (label === null || label.length > MAX_LABEL || /[\r\n]/.test(label)) return fail(400, `A label is one line of up to ${MAX_LABEL} characters.`);
      labelRun(cwd, run.id, label);
      return Response.json({ ok: true });
    }
    if (sub.endsWith("/pin")) {
      const typed = (await req.json().catch(() => null)) as { pinned?: unknown } | null;
      if (typeof typed?.pinned !== "boolean") return fail(400, "Say {pinned:true} or {pinned:false}.");
      const done = pinRun(cwd, run.id, typed.pinned);
      return done === "full" ? fail(429, `Only ${MAX_PINNED} runs can be pinned: unpin one first.`) : Response.json({ ok: true });
    }
    if (sub.endsWith("/input")) {
      if (run.ended !== null) return fail(409, "That command has finished.");
      const typed = (await req.json().catch(() => null)) as { line?: unknown; eof?: unknown; interrupt?: unknown } | null;
      if (typed?.interrupt === true) run.interrupt();
      else if (typed?.eof === true) run.input(null);
      else if (typeof typed?.line === "string" && typed.line.length <= MAX_COMMAND_CHARS && !/[\r\n]/.test(typed.line)) run.input(`${typed.line}\n`);
      else return fail(400, `An answer is one line of up to ${MAX_COMMAND_CHARS} characters, or {eof:true} or {interrupt:true}.`);
      return Response.json({ ok: true });
    }
    run.stop();
    return Response.json({ ok: true });
  }
  const body = (await req.json().catch(() => null)) as { command?: unknown } | null;
  const command = typeof body?.command === "string" ? body.command.trim() : "";
  if (!command || command.length > MAX_COMMAND_CHARS) return fail(400, `A command is 1-${MAX_COMMAND_CHARS} characters.`);
  const run = startRun(cwd, command, paneId);
  return typeof run === "string" ? fail(429, run) : Response.json({ ok: true, run: summary(run) });
}
