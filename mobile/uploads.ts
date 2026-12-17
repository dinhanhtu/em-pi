// Pictures attached to a message from the phone. The agent runs on this machine, so the file only has to exist
// where it can read it: the client puts `@<path>` in the message (omp and Claude Code read an image that way,
// and an agent that does not still gets a path it can open). Files are private and deleted after a week.

import { chmodSync, existsSync, mkdirSync, readdirSync, statSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { resolve, type Failure } from "./screen.ts";

export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
const KEEP_MS = 7 * 24 * 3600 * 1000;
// Documents the agent can open from a path. Office files are zip containers with no distinct magic, so the pick is by extension.
const DOC_EXT = /^(docx?|xlsx?|xlsm|pptx?|pdf|txt|md|markdown|csv|tsv|json|log|xml|ya?ml|html?|py|js|ts|tsx|jsx|rs|go|c|h|sh)$/i;

export const uploadDir = (env: Record<string, string | undefined> = process.env): string => env.MOBILE_UPLOAD_DIR || join(homedir(), ".cache", "em-pi", "uploads");

const UPLOAD_NAME = /^\d{14}-[0-9a-f]{8}\.(png|jpg|gif|webp)$/;

/** A path this server saved an upload at (the folder and the name `attachImage` makes), never any other file a client names. */
export const isUploadPath = (p: string, dir = uploadDir()): boolean => p === join(dir, basename(p)) && dirname(p) === dir && UPLOAD_NAME.test(basename(p));

export { existsSync as uploadExists };

/** The format by its magic bytes, not by what the client claims. */
export function imageType(b: Uint8Array): "png" | "jpg" | "gif" | "webp" | null {
  const at = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  if (b[0] === 0x89 && at(1, "PNG\r\n\x1a\n")) return "png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (at(0, "GIF87a") || at(0, "GIF89a")) return "gif";
  if (at(0, "RIFF") && at(8, "WEBP")) return "webp";
  return null;
}

export function purge(dir: string, now: number): void {
  for (const name of readdirSync(dir)) {
    try {
      if (now - statSync(join(dir, name)).mtimeMs > KEEP_MS) unlinkSync(join(dir, name));
    } catch {}
  }
}

type Saved = { ok: true; path: string } | Failure;

/** Saves a picture whose bytes really are one, for a message box that is not tied to a pane (the steward's). */
export async function saveImage(bytes: Uint8Array, dir = uploadDir(), now = Date.now()): Promise<Saved> {
  if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) return { ok: false, error: `Image must be 1 byte to ${MAX_IMAGE_BYTES / 1024 / 1024} MB.`, status: 413 };
  const ext = imageType(bytes);
  if (!ext) return { ok: false, error: "Only PNG, JPEG, GIF or WebP images.", status: 415 };
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  purge(dir, now);
  const stamp = new Date(now).toISOString().replace(/\D/g, "").slice(0, 14);
  const path = join(dir, `${stamp}-${crypto.randomUUID().slice(0, 8)}.${ext}`);
  await Bun.write(path, bytes);
  chmodSync(path, 0o600);
  return { ok: true, path };
}

/** Saves a document (office file, pdf, text) and returns the path an agent reads it at. It only lands on disk, so no tmux is needed. */
export async function saveFile(name: string, bytes: Uint8Array, dir = uploadDir(), now = Date.now()): Promise<Saved> {
  if (bytes.length === 0 || bytes.length > MAX_FILE_BYTES) return { ok: false, error: `File must be 1 byte to ${MAX_FILE_BYTES / 1024 / 1024} MB.`, status: 413 };
  const safe = basename(name).replace(/[^\w.-]+/g, "_").replace(/^\.+/, "").slice(-80) || "file";
  const ext = safe.includes(".") ? safe.slice(safe.lastIndexOf(".") + 1) : "";
  if (!DOC_EXT.test(ext)) return { ok: false, error: "Attach a document (docx, xlsx, pptx, pdf, txt, csv) or an image.", status: 415 };
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  purge(dir, now);
  const stamp = new Date(now).toISOString().replace(/\D/g, "").slice(0, 14);
  const path = join(dir, `${stamp}-${crypto.randomUUID().slice(0, 8)}-${safe}`);
  await Bun.write(path, bytes);
  chmodSync(path, 0o600);
  return { ok: true, path };
}

async function agentPane(paneId: string): Promise<Failure | null> {
  const r = await resolve(paneId);
  if ("ok" in r) return r;
  return r.agent ? null : { ok: false, error: "This pane is not running an agent.", status: 403 };
}

export async function attachImage(paneId: string, bytes: Uint8Array, dir = uploadDir(), now = Date.now()): Promise<Saved> {
  return (await agentPane(paneId)) ?? saveImage(bytes, dir, now);
}

export async function attachFile(paneId: string, name: string, bytes: Uint8Array, dir = uploadDir(), now = Date.now()): Promise<Saved> {
  return (await agentPane(paneId)) ?? saveFile(name, bytes, dir, now);
}
