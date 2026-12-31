// `s` in the text client's Explorer: the phone's "Elsewhere in the project". `/` only filters the open folder, so a file named
// in passing (`ExplorerFind`, `build.gradle`) sat in a folder the person had to walk to. The server's
// `GET /api/panes/<id>/explorer/find` does the walk, for a rex `rx:` pane as for a tmux one.

import type { Api } from "./api.ts";
import type { NewestState } from "./explorer-newest.ts";
import { clip } from "./term.ts";
import { t } from "./theme.ts";

export interface FoundEntry {
  path: string;
  name: string;
  kind: "dir" | "file";
}

/** The newest list's state with project matches (files and folders) in place of its files, so its keys apply as they are. */
export type FindState = Omit<NewestState, "files"> & { files: FoundEntry[] };

/** The phone searches from two characters on; one letter would match half the project. */
export const FIND_MIN_CHARS = 2;

export const startFind = (): FindState => ({ files: [], truncated: false, q: "", word: "", sel: 0 });

export async function readFind(api: Api, paneId: string, q: string): Promise<Pick<FindState, "files" | "truncated">> {
  const r = await api.get<{ matches: FoundEntry[]; truncated: boolean }>(`/api/panes/${encodeURIComponent(paneId)}/explorer/find?q=${encodeURIComponent(q.trim())}`);
  return { files: r.matches, truncated: r.truncated };
}

/** One row per match, the phone's path and its folder/file word; an empty list says why. */
export function findLines(s: FindState, w: number): string[] {
  const rows = s.files.map((f) => clip(`  ${t.fg(f.kind === "dir" ? `${f.path}/` : f.path)} ${t.muted(f.kind === "dir" ? "folder" : "file")}`, w));
  if (rows.length === 0) rows.push(t.muted(s.q ? "Nothing in the project matches." : "Type words of a file or folder name or path."));
  if (s.truncated) rows.push(clip(t.muted(`Showing the best ${s.files.length}: search for more words to narrow it.`), w));
  return rows;
}

export const findHint = (s: FindState): string =>
  s.word !== null ? "type words of the name or path · Enter search · Esc cancel" : "↑↓ choose · Enter open · / search again · r read again · q back";
