// Attaching a file or picture to a message from the text client, as the phone's attach button does: the bytes go up
// (POST /api/panes/:id/image or /file?name=) and the message gets `@<path on the server>`. On a rex pane this is the only way
// in, since nothing can be pasted or dragged. The server refuses what it will not take (a picture on a rex pane, a type it
// does not read); its words are shown as they come.

import { homedir } from "node:os";
import { basename, extname, resolve } from "node:path";
import { statSync } from "node:fs";
import type { Api } from "./api.ts";

/** The server's own limits (uploads.ts); checked here so a big file is refused before it is read and sent. */
export const IMAGE_MAX = 15 * 1024 * 1024;
export const FILE_MAX = 50 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp" };

export type AttachBox = { text: string };

export const startAttach = (): AttachBox => ({ text: "" });

export const attachPrompt = (box: AttachBox): string => `Attach file: ${box.text}`;

/** One key while typing the path: "send" / "cancel" when the person is done. */
export function attachKey(box: AttachBox, k: string): "send" | "cancel" | "typing" {
  if (k === "enter") return box.text.trim() === "" ? "cancel" : "send";
  if (k === "esc") return "cancel";
  if (k === "backspace") box.text = [...box.text].slice(0, -1).join("");
  else if ([...k].length === 1 && k >= " ") box.text += k;
  return "typing";
}

export const localPath = (typed: string, cwd = process.cwd()): string => {
  const t = typed.trim().replace(/^(['"])(.*)\1$/, "$2");
  return resolve(cwd, t === "~" || t.startsWith("~/") ? homedir() + t.slice(1) : t);
};

export type Upload = { route: string; name: string; type: string; limit: number };

export const uploadFor = (path: string): Upload => {
  const type = IMAGE_TYPES[extname(path).toLowerCase()];
  const name = basename(path);
  return type ? { route: "image", name, type, limit: IMAGE_MAX } : { route: `file?name=${encodeURIComponent(name)}`, name, type: "application/octet-stream", limit: FILE_MAX };
};

/** What to say when the typed path cannot be sent, or null when it can. */
export function attachRefusal(path: string, up: Upload): string | null {
  let st;
  try {
    st = statSync(path);
  } catch {
    return `No such file: ${path}`;
  }
  if (!st.isFile()) return `${path} is not a file.`;
  if (st.size === 0) return `${up.name} is empty.`;
  if (st.size > up.limit) return `${up.name} is too large (limit ${up.limit / 1024 / 1024} MB).`;
  return null;
}

/** The text with the attachment named in it: after what was already typed, a space between. */
export const withAttached = (text: string, serverPath: string): string => (text.trim() === "" ? `@${serverPath}` : `${text.replace(/\s+$/, "")} @${serverPath}`);

/** Uploads the file the person typed the path of and returns where the server saved it; throws with a sentence to show. */
export async function attachFile(api: Api, paneId: string, typed: string): Promise<string> {
  const path = localPath(typed);
  const up = uploadFor(path);
  const refusal = attachRefusal(path, up);
  if (refusal) throw new Error(refusal);
  const bytes = new Uint8Array(await Bun.file(path).arrayBuffer());
  return (await api.upload<{ path: string }>(`/api/panes/${encodeURIComponent(paneId)}/${up.route}`, bytes, up.type)).path;
}
