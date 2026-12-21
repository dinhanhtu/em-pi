// A link to a file that the files host (a dufs behind its own login, rooted at ~/Develop) serves, for sharing from the Explorer.
// The host and root are this machine's setup, not the repo's: EM_PI_FILES_URL / ~/.config/em-pi/files-url and
// EM_PI_FILES_ROOT / files-root (default ~/Develop). With no URL set there is no link and the Explorer shows no button.

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, posix } from "node:path";
import { CONFIG_DIR, isAuthed } from "./auth.ts";

export interface FilesHost { url: string; root: string }

const setting = (env: string, file: string, dir: string): string =>
  process.env[env]?.trim() || (existsSync(join(dir, file)) ? readFileSync(join(dir, file), "utf8").trim() : "");

export function filesHost(dir = CONFIG_DIR): FilesHost | null {
  const url = setting("EM_PI_FILES_URL", "files-url", dir).replace(/\/+$/, "");
  if (!url) return null;
  return { url, root: (setting("EM_PI_FILES_ROOT", "files-root", dir) || join(homedir(), "Develop")).replace(/\/+$/, "") };
}

/** The link for an absolute path under the host's root; null for anything outside it (a ".." is resolved first, so it cannot climb out). */
export function fileLink(host: FilesHost, absolute: string): string | null {
  if (!absolute.startsWith("/")) return null;
  const clean = posix.normalize(absolute);
  if (!clean.startsWith(`${host.root}/`)) return null;
  return `${host.url}/${clean.slice(host.root.length + 1).split("/").map(encodeURIComponent).join("/")}`;
}

export function handleFileLink(req: Request, url: URL, token: string | null, dir = CONFIG_DIR): Response | null {
  if (url.pathname !== "/api/file-link" || req.method !== "GET") return null;
  if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const host = filesHost(dir);
  return Response.json({ ok: true, url: host ? fileLink(host, url.searchParams.get("path") ?? "") : null });
}
