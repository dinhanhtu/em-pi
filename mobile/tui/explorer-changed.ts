// `c` in the text client's Explorer folder view: the phone's *Changed* chip (`ExplorerChanged.tsx`).
// Lists every file or new folder git reports as changed anywhere in the project (`changedRows` in `web/src/explorerLogic.ts`),
// so what an agent in a rex `rx:` block touched several folders down is one key away.

import { changedRows } from "../web/src/explorerLogic.ts";
import type { Api } from "./api.ts";
import { clip } from "./term.ts";
import { t } from "./theme.ts";

export interface ChangedState {
  paths: string[];
  sel: number;
}

export type ChangedAction = "open" | "read" | "close" | null;

export const startChanged = (paths: string[]): ChangedState => ({ paths, sel: 0 });

export async function readChanged(api: Api, paneId: string): Promise<string[]> {
  return (await api.get<{ paths: string[] }>(`/api/panes/${encodeURIComponent(paneId)}/explorer/changed`)).paths;
}

/** Moves the choice and says what the app must do next: open the chosen item, read changed paths again, or leave. */
export function changedKey(s: ChangedState, k: string): ChangedAction {
  const { rows } = changedRows(s.paths);
  const last = Math.max(0, rows.length - 1);
  if (k === "q" || k === "esc" || k === "backspace") return "close";
  if (k === "up" || k === "k") s.sel = Math.max(0, s.sel - 1);
  else if (k === "down" || k === "j") s.sel = Math.min(last, s.sel + 1);
  else if (k === "g") s.sel = 0;
  else if (k === "G") s.sel = last;
  else if (k === "r") return "read";
  else if (k === "enter" && rows[s.sel]) return "open";
  return null;
}

/** One row per changed item using the phone's `changedRows` order and labels; an empty list or cut list says why. */
export function changedLines(s: ChangedState, w: number): string[] {
  const { rows, more } = changedRows(s.paths);
  const out = rows.map((r) => clip(`  ${t.fg(r.kind === "dir" ? `${r.path}/` : r.path)} ${t.muted(r.kind === "dir" ? "new folder" : "changed")}`, w));
  if (out.length === 0) out.push(t.muted("Nothing changed in the project."));
  if (more > 0) out.push(clip(t.muted(`And ${more} more.`), w));
  return out;
}

export const changedHint = (s: ChangedState): string =>
  changedRows(s.paths).rows.length > 0 ? "↑↓ choose · Enter open · r read again · q back" : "r read again · q back";
