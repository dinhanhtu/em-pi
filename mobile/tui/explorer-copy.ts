// `y` and `L` in the text client's Explorer: the chosen file or folder's path, or the link the files host serves for it
// (the phone's *Copy path* and *Copy link*, which read `GET /api/file-link`).

import { absolutePath } from "../web/src/explorerLogic.ts";
import type { Api } from "./api.ts";
import { explorerRows, type ExplorerState } from "./explorer.ts";

export interface CopyNote {
  text: string;
  bad: boolean;
}

/** The absolute path of the open file, else of the row chosen in the folder; `..` and an empty folder choose nothing. */
export function explorerTarget(m: Pick<ExplorerState, "root" | "path" | "file" | "entries" | "filter" | "sel">): string | null {
  if (m.file) return absolutePath(m.root, m.file.path);
  const row = explorerRows(m)[m.sel];
  return row && !row.up ? absolutePath(m.root, row.entry.path) : null;
}

/** Copies the target's path, or its link when `link`; the note says what was copied or why nothing was. */
export async function copyExplorerTarget(api: Api, m: Parameters<typeof explorerTarget>[0], link: boolean, copy: (text: string) => void): Promise<CopyNote> {
  const target = explorerTarget(m);
  if (!target) return { text: "Choose a file or folder first.", bad: true };
  if (!link) {
    copy(target);
    return { text: `Copied ${target}`, bad: false };
  }
  const r = await api.get<{ url: string | null }>(`/api/file-link?path=${encodeURIComponent(target)}`);
  if (!r.url) return { text: "No link: the files host is not set up here, or this is outside its folder.", bad: true };
  copy(r.url);
  return { text: `Copied ${r.url}`, bad: false };
}
