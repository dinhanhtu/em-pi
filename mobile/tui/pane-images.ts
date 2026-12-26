// `I` in an open agent pane: the phone's "Recent images" strip. The live screen is plain text, so a pasted screenshot shows only as
// "[Image #1]"; the pane's session holds the pictures, and the server names its session for a rex `rx:` pane as for a tmux one.
// A terminal cannot draw them, so Enter saves the chosen one to a temp folder and copies its path.

import { mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Api } from "./api.ts";
import { paneSession } from "./pane-transcript.ts";
import { queuedMove } from "./queued.ts";
import { t } from "./theme.ts";
import { recentImages } from "../web/src/logic.ts";
import type { Entry } from "../web/src/types.ts";

export interface ImagePick {
  urls: string[];
  sel: number;
}

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/gif": "gif", "image/webp": "webp" };

/** The session's newest pictures in the phone's order (oldest first), the cursor on the newest; or the server's reason there are none. */
export async function fetchImages(api: Api, paneId: string): Promise<ImagePick | { note: string }> {
  const s = await paneSession(api, paneId);
  if ("note" in s) return s;
  const page = await api.get<{ entries: Entry[] }>(`/api/sessions/${encodeURIComponent(s.id)}?limit=100`).catch((err: Error) => err);
  if (page instanceof Error) return { note: page.message };
  const urls = recentImages(page.entries ?? []);
  return urls.length ? { urls, sel: urls.length - 1 } : { note: "This session has no pictures." };
}

/** One key in the list: the chosen url on Enter, "back" on Esc/q, null while still choosing. */
export function imageKey(p: ImagePick, k: string): string | "back" | null {
  if (k === "q" || k === "esc") return "back";
  if (k === "enter") return p.urls[p.sel] ?? null;
  p.sel = queuedMove(p.sel, p.urls.length, k);
  return null;
}

export const imageLines = (p: ImagePick): string[] =>
  p.urls.map((u, i) => `${i === p.sel ? "\u203a" : " "} ${i + 1}  ${t.muted(u.split("/").slice(-2).join("/"))}`);

/** The picture's bytes written under `dir` named by its url (so saving it twice reuses the file); returns the path. */
export async function saveImage(api: Api, url: string, dir = join(tmpdir(), "em-pi-images")): Promise<string> {
  const { bytes, type } = await api.bytes(url);
  await mkdir(dir, { recursive: true });
  const path = join(dir, `${url.split("/").slice(-3).join("-").replace(/[^A-Za-z0-9._-]/g, "_")}.${EXT[type.split(";")[0]!.trim()] ?? "bin"}`);
  await Bun.write(path, bytes);
  return path;
}
