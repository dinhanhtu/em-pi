// Folder and file explorer for a pane's project directory:
// GET /api/panes/<id>/explorer?path=<rel>       -> {root, rootName, path, entries, truncated}
// GET /api/panes/<id>/explorer/file?path=<rel>  -> {path, name, size, mtime, binary, text, truncated}
// GET /api/panes/<id>/explorer/file?path=<rel>&download=1 -> the file's bytes as an attachment (the Android app saves it to Downloads)
// Every path is resolved inside the pane's working folder; the browser never names an arbitrary host path.

import { PANE_ID_RE } from "./agents.ts";
import { isAuthed } from "./auth.ts";
import { listExplorerDir, readExplorerFile, resolveExplorerDownload } from "./explorer-fs.ts";
import { projectCwd } from "./pane-session.ts";
import { resolve } from "./screen.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleExplorer(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/explorer(?:\/(file))?$/);
  if (!m || req.method !== "GET") return null;
  if (!isAuthed(req, token)) return fail(401, "unauthorized");

  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const r = await resolve(paneId);
  if ("ok" in r) return fail(r.status, r.error);
  const cwd = await projectCwd(r.pane, r.target);
  const relPath = url.searchParams.get("path") ?? "";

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
    const out = await readExplorerFile(cwd, relPath);
    return out.ok ? Response.json(out) : fail(out.status, out.error);
  }
  const out = listExplorerDir(cwd, relPath);
  return out.ok ? Response.json(out) : fail(out.status, out.error);
}
