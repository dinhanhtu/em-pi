// POST /api/upload/image and POST /api/upload/file?name=<name> (raw body) -> {ok, path}: saves what a message box without a pane
// (the steward's, the pane list's quick send) attaches; the box puts `@<path>` in its message. Same limits as a pane's own upload.

import { requireWrite } from "./auth.ts";
import { MAX_FILE_BYTES, MAX_IMAGE_BYTES, saveFile, saveImage } from "./uploads.ts";

export async function handleUpload(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const kind = url.pathname.match(/^\/api\/upload\/(image|file)$/)?.[1];
  if (!kind || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const limit = kind === "image" ? MAX_IMAGE_BYTES : MAX_FILE_BYTES;
  if (Number(req.headers.get("content-length") ?? 0) > limit) return Response.json({ ok: false, error: `${kind === "image" ? "Image" : "File"} is too large.` }, { status: 413 });
  const bytes = new Uint8Array(await req.arrayBuffer());
  const r = kind === "image" ? await saveImage(bytes) : await saveFile(url.searchParams.get("name") ?? "file", bytes);
  return r.ok ? Response.json(r) : Response.json({ ok: false, error: r.error }, { status: r.status });
}
