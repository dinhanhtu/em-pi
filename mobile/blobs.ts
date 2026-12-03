// Images pasted into omp sessions live as content-addressed files in omp's blob store;
// transcript entries carry only the sha256. Served read-only, and only if the bytes
// really are a raster image, so the store cannot be used to read anything else.

import { homedir } from "node:os";
import { join } from "node:path";
import { requireWrite } from "./auth.ts";

export const blobsDir = (env: Record<string, string | undefined> = process.env): string =>
  env.OMP_BLOBS_DIR ?? join(homedir(), ".omp", "agent", "blobs");

const HASH_RE = /^[0-9a-f]{64}$/;
const MAX_BYTES = 25 * 1024 * 1024;

/** Image type from the first bytes, or null when they are not PNG, JPEG, GIF or WebP. */
export function sniffImage(head: Uint8Array): string | null {
  const is = (...bytes: number[]) => bytes.every((b, i) => head[i] === b);
  if (is(0x89, 0x50, 0x4e, 0x47)) return "image/png";
  if (is(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (is(0x47, 0x49, 0x46, 0x38)) return "image/gif";
  if (is(0x52, 0x49, 0x46, 0x46) && head[8] === 0x57 && head[9] === 0x45 && head[10] === 0x42 && head[11] === 0x50) return "image/webp";
  return null;
}

/** Null means the path is not a blob route. */
export async function handleBlob(req: Request, url: URL, token: string | null, dir = blobsDir()): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/blobs\/([^/]+)$/);
  if (!m || req.method !== "GET") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const hash = m[1]!;
  if (!HASH_RE.test(hash)) return Response.json({ ok: false, error: "Bad blob id." }, { status: 400 });
  const file = Bun.file(join(dir, hash));
  if (!(await file.exists())) return Response.json({ ok: false, error: "Blob not found." }, { status: 404 });
  if (file.size > MAX_BYTES) return Response.json({ ok: false, error: "Blob too large." }, { status: 413 });
  const type = sniffImage(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (!type) return Response.json({ ok: false, error: "Not an image." }, { status: 415 });
  return new Response(file, { headers: { "content-type": type, "x-content-type-options": "nosniff", "cache-control": "private, max-age=86400, immutable" } });
}
