// A picture attached from one paired device lands in the transcript as `@<path>` text, and the path means nothing on
// another device. This serves those uploads and points the message at them, so every device shows the same picture.

import { existsSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { requireWrite } from "./auth.ts";
import { sniffImage } from "./blobs.ts";
import { isUploadPath, uploadDir } from "./uploads.ts";
import type { Entry } from "./transcript.ts";

const ROUTE = /^\/api\/uploads\/([^/]+)$/;
const MAX_LISTED = 18;
const MENTION = /@(\/[^\s@]+)/g;
const MAX_SHOWN = 4;

/** The newest uploads from every paired device, newest first: the names carry their UTC stamp, so sorting them is sorting by time. */
export function listUploads(dir = uploadDir()): { name: string; path: string; url: string }[] {
  let names: string[] = [];
  try {
    names = readdirSync(dir);
  } catch {} // no picture was ever attached: nothing to pick
  return names
    .filter((n) => isUploadPath(join(dir, n), dir))
    .sort()
    .reverse()
    .slice(0, MAX_LISTED)
    .map((name) => ({ name, path: join(dir, name), url: `/api/uploads/${name}` }));
}

/** Null means the path is not an upload route. Only files `attachImage` made are served, never a path the client picks. */
export async function handleUpload(req: Request, url: URL, token: string | null, dir = uploadDir()): Promise<Response | null> {
  const m = url.pathname.match(ROUTE);
  const list = url.pathname === "/api/uploads";
  if ((!m && !list) || req.method !== "GET") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  if (list) return Response.json({ ok: true, pictures: listUploads(dir) });
  const name = decodeURIComponent(m![1]!);
  const path = join(dir, name);
  if (!isUploadPath(path, dir)) return Response.json({ ok: false, error: "Bad upload id." }, { status: 400 });
  const file = Bun.file(path);
  if (!(await file.exists())) return Response.json({ ok: false, error: "Upload not found or already deleted." }, { status: 404 });
  const type = sniffImage(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (!type) return Response.json({ ok: false, error: "Not an image." }, { status: 415 });
  return new Response(file, { headers: { "content-type": type, "x-content-type-options": "nosniff", "cache-control": "private, max-age=86400, immutable" } });
}

/** A message that mentions uploads gets their URLs as images, so the picture shows on every device and not only where it was sent. */
export function withUploadImages(e: Entry, dir = uploadDir()): Entry {
  if (e.kind !== "user" || !e.text.includes("@")) return e;
  const names = [...e.text.matchAll(MENTION)].map((m) => m[1]!).filter((p) => isUploadPath(p, dir) && existsSync(p)).map((p) => basename(p));
  const urls = [...new Set(names)].slice(0, MAX_SHOWN).map((n) => `/api/uploads/${n}`).filter((u) => !e.images?.includes(u));
  if (urls.length) e.images = [...(e.images ?? []), ...urls];
  return e;
}
