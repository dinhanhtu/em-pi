// Folder and file explorer for a pane's project directory:
// GET /api/panes/<id>/explorer?path=<rel>       -> {root, rootName, path, entries, truncated}
// GET /api/panes/<id>/explorer/file?path=<rel>  -> {path, name, size, mtime, binary, text, truncated, tail}
// GET /api/panes/<id>/explorer/file?path=<rel>&tail=1 -> the same, but a file over 200 KB gives its last 200 KB (tail: true)
// GET /api/panes/<id>/explorer/file?path=<rel>&download=1 -> the file's bytes as an attachment (the Android app saves it to Downloads)
// GET /api/panes/<id>/explorer/file?path=<rel>&inline=1   -> an image file's bytes inline, for the file view's preview
// GET /api/panes/<id>/explorer/image?path=<path> -> the picture a reply names, as bytes: a raster file in the project, ~/Pictures, the uploads or the temp folder (reply-image.ts)
// GET /api/panes/<id>/explorer/find?q=<words>   -> {matches: [{path, name, kind}], truncated}: files and folders anywhere in the project
// GET /api/panes/<id>/explorer/newest          -> {files: [{path, name, size, mtime}], truncated}: the files written last anywhere in the project, build output included; ?q= keeps those whose path holds every word
// GET /api/panes/<id>/explorer/changed         -> {paths}: files git reports changed under the folder (a new folder ends in "/")
// GET /api/panes/<id>/explorer/diff?path=<rel>  -> {diff, truncated}: that file's change since the last commit
// Every path is resolved inside the pane's working folder; the browser never names an arbitrary host path (image is the one
// route that reads outside it, for raster pictures in a few named folders only).

import { PANE_ID_RE } from "./agents.ts";
import { isAuthed } from "./auth.ts";
import { changedInFolder, fileChange } from "./explorer-changed.ts";
import { findInProject } from "./explorer-find.ts";
import { newestInProject } from "./explorer-newest.ts";
import { listExplorerDir, readExplorerFile, resolveExplorerDownload } from "./explorer-fs.ts";
import { projectCwd } from "./pane-session.ts";
import { imageMime, resolveReplyImage } from "./reply-image.ts";
import { resolve } from "./screen.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleExplorer(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/explorer(?:\/(file|find|changed|diff|newest|image))?$/);
  if (!m || req.method !== "GET") return null;
  if (!isAuthed(req, token)) return fail(401, "unauthorized");

  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const r = await resolve(paneId);
  if ("ok" in r) return fail(r.status, r.error);
  const cwd = await projectCwd(r.pane, r.target);
  const relPath = url.searchParams.get("path") ?? "";

  if (m[2] === "image") {
    const out = resolveReplyImage(cwd, relPath);
    if (!out.ok) return fail(out.status, out.error);
    return new Response(Bun.file(out.file), {
      headers: { "content-type": out.type, "content-length": String(out.size), "content-disposition": "inline", "cache-control": "no-store" },
    });
  }
  if (m[2] === "changed") return Response.json({ paths: await changedInFolder(cwd) });
  if (m[2] === "diff") {
    const out = resolveExplorerDownload(cwd, relPath);
    if (!out.ok) return fail(out.status, out.error);
    const d = await fileChange(cwd, relPath, out.file);
    return d.ok ? Response.json(d) : fail(502, d.error);
  }
  if (m[2] === "newest") {
    const newest = newestInProject(cwd, url.searchParams.get("q") ?? "");
    return newest.ok ? Response.json(newest) : fail(newest.status, newest.error);
  }
  if (m[2] === "find") {
    const found = findInProject(cwd, url.searchParams.get("q") ?? "");
    return found.ok ? Response.json(found) : fail(found.status, found.error);
  }
  if (m[2] === "file" && url.searchParams.get("inline") === "1") {
    const out = resolveExplorerDownload(cwd, relPath);
    if (!out.ok) return fail(out.status, out.error);
    const type = imageMime(out.name);
    if (!type) return fail(415, "Not a previewable image.");
    return new Response(Bun.file(out.file), {
      headers: {
        "content-type": type,
        "content-length": String(out.size),
        // Shown in the page, never saved; the phone app leaves an <img> subresource alone.
        "content-disposition": "inline",
        "cache-control": "no-store",
      },
    });
  }
  if (m[2] === "file" && url.searchParams.get("download") === "1") {
    const out = resolveExplorerDownload(cwd, relPath);
    if (!out.ok) return fail(out.status, out.error);
    return new Response(Bun.file(out.file), {
      headers: {
        // The installer only offers an APK as an install when the type says so.
        "content-type": out.name.toLowerCase().endsWith(".apk") ? "application/vnd.android.package-archive" : "application/octet-stream",
        "content-length": String(out.size),
        "content-disposition": `attachment; filename="${out.name.replace(/["\\\r\n]/g, "_")}"`,
        "cache-control": "no-store",
      },
    });
  }
  if (m[2] === "file") {
    const out = await readExplorerFile(cwd, relPath, url.searchParams.get("tail") === "1");
    return out.ok ? Response.json(out) : fail(out.status, out.error);
  }
  const out = listExplorerDir(cwd, relPath);
  return out.ok ? Response.json(out) : fail(out.status, out.error);
}
