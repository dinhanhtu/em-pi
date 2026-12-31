// `n` in the text client's Explorer: the phone's *Newest* chip. The files written last anywhere in the project, build output
// included, so what a build just made (an APK six folders down) is one key away instead of a walk through every folder.
// The server's `GET /api/panes/<id>/explorer/newest` does the walk, for a rex `rx:` pane as for a tmux one.

import { sizeLabel, timeAgo } from "../web/src/logic.ts";
import type { Api } from "./api.ts";
import { clip } from "./term.ts";
import { t } from "./theme.ts";

export interface NewestFile {
  path: string;
  name: string;
  size: number;
  mtime: number;
}

export interface NewestState {
  files: NewestFile[];
  truncated: boolean;
  /** The words the list is narrowed by. */
  q: string;
  /** The words being typed (`/`), not yet applied; null when no box is open. */
  word: string | null;
  sel: number;
}

export type NewestAction = "open" | "read" | "close" | null;

export async function readNewest(api: Api, paneId: string, q: string): Promise<Pick<NewestState, "files" | "truncated">> {
  const words = q.trim();
  return api.get(`/api/panes/${encodeURIComponent(paneId)}/explorer/newest${words ? `?q=${encodeURIComponent(words)}` : ""}`);
}

/** Moves the choice, edits the typed words, and says what the app must do next: open the chosen file, read the list again, or leave. */
export function newestKey(s: Pick<NewestState, "q" | "word" | "sel"> & { files: readonly unknown[] }, k: string): NewestAction {
  if (s.word !== null) {
    if (k === "esc") s.word = null;
    else if (k === "enter") {
      s.q = s.word.trim();
      s.word = null;
      return "read";
    } else if (k === "backspace") s.word = s.word ? [...s.word].slice(0, -1).join("") : null;
    else if ([...k].length === 1) s.word += k;
    return null;
  }
  const last = Math.max(0, s.files.length - 1);
  if (k === "q" || k === "esc" || k === "backspace") return "close";
  if (k === "up" || k === "k") s.sel = Math.max(0, s.sel - 1);
  else if (k === "down" || k === "j") s.sel = Math.min(last, s.sel + 1);
  else if (k === "g") s.sel = 0;
  else if (k === "G") s.sel = last;
  else if (k === "/") s.word = s.q;
  else if (k === "r") return "read";
  else if (k === "enter" && s.files[s.sel]) return "open";
  return null;
}

/** One row per file with the phone's meta, or the phone's words when there is none; a cut walk says a newer file may be missing. */
export function newestLines(s: NewestState, w: number): string[] {
  const rows = s.files.map((f) => clip(`  ${t.fg(f.path)} ${t.muted(`${sizeLabel(f.size)} · ${timeAgo(f.mtime)}`)}`, w));
  if (rows.length === 0) rows.push(t.muted(s.q ? "No file in the project has that in its path." : "No files in the project."));
  if (s.truncated) rows.push(clip(t.muted("The project is large: only the first 30,000 files were looked at, so a newer one may be missing."), w));
  return rows;
}

export const newestHint = (s: NewestState): string =>
  s.word !== null ? "type words of the name · Enter narrow · Esc cancel" : "↑↓ choose · Enter open · / narrow by name, e.g. apk · r read again · q back";
