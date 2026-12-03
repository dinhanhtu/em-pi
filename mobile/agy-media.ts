// Images referenced by agy transcripts: files the user uploaded into the conversation,
// and screenshots the agent viewed. The log names them by absolute path, so what may be
// served is limited to the conversation's own directory and the screenshots folders, and
// only if the file really is a raster image.

import { realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, sep } from "node:path";
import { requireWrite } from "./auth.ts";
import { sniffImage } from "./blobs.ts";
import { agyDir } from "./agy-sessions.ts";
import { UUID_RE } from "./sessions.ts";

export const IMAGE_EXT = /\.(png|jpe?g|webp|gif)$/i;
const MAX_BYTES = 25 * 1024 * 1024;

/** Directories an image may be served from for this conversation; MOBILE_IMAGE_DIRS adds more (comma separated). */
export function mediaRoots(id: string, env: Record<string, string | undefined> = process.env): string[] {
  const extra = (env.MOBILE_IMAGE_DIRS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return [join(agyDir(env), "brain", id), join(homedir(), "Pictures"), ...extra];
}

/** Cheap check on the text of a path, used before a URL is handed out; the route checks the real path again. */
export const isMediaPath = (id: string, path: string): boolean =>
  IMAGE_EXT.test(path) && !path.split("/").includes("..") && mediaRoots(id).some((r) => path.startsWith(r + sep));

export const mediaUrl = (id: string, path: string): string => `/api/sessions/${id}/media?path=${encodeURIComponent(path)}`;

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

/** Null means the path is not a media route. */
export async function handleAgyMedia(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/sessions\/([^/]+)\/media$/);
  if (!m || req.method !== "GET") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const id = m[1]!;
  const wanted = url.searchParams.get("path") ?? "";
  if (!UUID_RE.test(id) || !wanted.startsWith("/") || !IMAGE_EXT.test(wanted)) return fail(400, "Bad request.");
  let real: string;
  try {
    real = realpathSync(wanted); // resolves symlinks, so a link inside an allowed folder cannot lead out of it
  } catch {
    return fail(404, "Image not found.");
  }
  const roots = mediaRoots(id).flatMap((r) => {
    try {
      return [realpathSync(r)];
    } catch {
      return [];
    }
  });
  if (!roots.some((r) => real.startsWith(r + sep))) return fail(403, "Not an allowed image folder.");
  const st = statSync(real);
  if (!st.isFile() || st.size > MAX_BYTES) return fail(413, "Image too large.");
  const file = Bun.file(real);
  const type = sniffImage(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (!type) return fail(415, "Not an image.");
  return new Response(file, { headers: { "content-type": type, "x-content-type-options": "nosniff", "cache-control": "private, max-age=3600" } });
}
