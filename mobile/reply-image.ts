// The picture a reply names in an `<img src="...">` or `![](...)`: the agent writes a path on the host, so the phone asks for it by pane.
// Only raster image files are served, and only from the pane's project, the user's Pictures folder, the phone's own uploads and the
// temp folder: a path the agent names is never a way to read an arbitrary host file.

import { realpathSync, statSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, isAbsolute, join, resolve, sep } from "node:path";
import { uploadDir } from "./uploads.ts";

// SVG stays out: opened on its own it is a same-origin document that could run script.
export const IMAGE_MIME: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif",
  webp: "image/webp", avif: "image/avif", bmp: "image/bmp", ico: "image/x-icon",
};
export const imageMime = (name: string): string | null => IMAGE_MIME[name.toLowerCase().split(".").pop() ?? ""] ?? null;

export type ReplyImage = { ok: true; file: string; name: string; size: number; type: string } | { ok: false; status: number; error: string };

/** The folders besides the project that a reply's picture may come from. */
export const picturesRoots = (): string[] => [join(homedir(), "Pictures"), uploadDir(), tmpdir()];

const within = (root: string, file: string) => file === root || file.startsWith(root + sep);

/** `src` is an absolute path, a `file://` path, or relative to the project; the file's real path must lie in `cwd` or one of `extra`. */
export function resolveReplyImage(cwd: string, src: string, extra: string[] = picturesRoots()): ReplyImage {
  const raw = src.replace(/^file:\/\//, "");
  if (!raw.trim() || raw.includes("\0")) return { ok: false, status: 400, error: "Give an image path." };
  const type = imageMime(raw);
  if (!type) return { ok: false, status: 415, error: "Not a previewable image." };
  let real: string;
  try {
    real = realpathSync(isAbsolute(raw) ? raw : resolve(cwd, raw));
  } catch {
    return { ok: false, status: 404, error: "Path not found." };
  }
  const roots: string[] = [];
  for (const r of [cwd, ...extra]) {
    try { roots.push(realpathSync(r)); } catch { /* a folder that does not exist holds no image */ }
  }
  if (!roots.some((r) => within(r, real))) return { ok: false, status: 404, error: "That image is outside the project." };
  try {
    const st = statSync(real);
    if (!st.isFile()) return { ok: false, status: 400, error: "Only plain files can be shown." };
    return { ok: true, file: real, name: basename(real), size: st.size, type };
  } catch (err) {
    return { ok: false, status: 500, error: `Could not read file: ${(err as Error).message}` };
  }
}
