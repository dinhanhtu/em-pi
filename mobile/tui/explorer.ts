// A pane's project as files: folders, files and the changed mark, drawn as the phone's Explorer lists them.
// The order, filter, breadcrumbs and changed check come from web/src/explorerLogic.ts, so the two agree.

import {
  explorerCrumbs,
  filterExplorerEntries,
  isChanged,
  isImagePath,
  sortExplorerEntries,
  type ExplorerEntry,
  type ExplorerFile,
  type ExplorerOrder,
} from "../web/src/explorerLogic.ts";
import { sizeLabel, timeAgo } from "../web/src/logic.ts";
import type { ChangedState } from "./explorer-changed.ts";
import type { FindState } from "./explorer-find.ts";
import type { NewestState } from "./explorer-newest.ts";
import { clip } from "./term.ts";
import { t } from "./theme.ts";

export interface ExplorerFileView extends ExplorerFile {
  from: number;
  at?: number;
  tail: boolean;
}

export interface ExplorerState {
  id: string;
  title: string;
  root: string;
  rootName: string;
  path: string;
  entries: ExplorerEntry[];
  truncated: boolean;
  changed: string[];
  sel: number;
  filter: string;
  filtering: boolean;
  order?: ExplorerOrder;
  file: ExplorerFileView | null;
  /** The project-wide changed-files list (`c`); an open file is drawn over it. */
  changedList?: ChangedState | null;
  /** The project-wide newest-files list (`n`); an open file is drawn over it. */
  newest?: NewestState | null;
  /** The project-wide find list (`s`); an open file is drawn over it. */
  find?: FindState | null;
}

export type ExplorerRow = { up: true } | { up: false; entry: ExplorerEntry };

export const EXPLORER_ORDERS: readonly ExplorerOrder[] = ["name", "newest", "largest"];

/** Steps through the phone's Explorer sort order: name → newest → largest → name. */
export function nextExplorerOrder(order: ExplorerOrder = "name"): ExplorerOrder {
  return EXPLORER_ORDERS[(EXPLORER_ORDERS.indexOf(order) + 1) % EXPLORER_ORDERS.length]!;
}

/** The folder's entries in the phone's order, narrowed by the typed filter; `..` leads unless a filter is on. */
export function explorerRows(m: Pick<ExplorerState, "entries" | "filter" | "path" | "order">): ExplorerRow[] {
  const shown = sortExplorerEntries(filterExplorerEntries(m.entries, m.filter), m.order ?? "name");
  const rows: ExplorerRow[] = m.path && !m.filter.trim() ? [{ up: true }] : [];
  return [...rows, ...shown.map((entry) => ({ up: false as const, entry }))];
}

/** The first row that is not `..`, or 0 when the folder holds nothing. */
export function firstEntryRow(rows: ExplorerRow[]): number {
  const at = rows.findIndex((r) => !r.up);
  return at >= 0 ? at : 0;
}

/** Header words for the folder view: project root and the folders down to the open one. */
export function explorerHeading(m: Pick<ExplorerState, "rootName" | "path">): string {
  return explorerCrumbs(m.rootName, m.path).map((c) => c.label).join(" / ");
}

/** One row per entry: the name (`/` on a folder), a yellow dot when git reports it changed, and the phone's meta. */
export function explorerLines(m: Pick<ExplorerState, "entries" | "filter" | "path" | "changed" | "order">, w: number): string[] {
  const rows = explorerRows(m);
  if (rows.length === 0) return [t.muted(m.entries.length ? "Nothing in this folder matches." : "This folder is empty.")];
  return rows.map((row) => {
    if (row.up) return clip(`  ${t.cyan("../")} ${t.muted("parent")}`, w);
    const e = row.entry;
    const name = e.kind === "dir" ? `${e.name}/` : e.name;
    const dot = isChanged(m.changed, e) ? ` ${t.yellow("●")}` : "";
    const meta = e.kind === "dir" ? (e.symlink ? "link · folder" : "folder") : `${sizeLabel(e.size)} · ${timeAgo(e.mtime)}`;
    return clip(`  ${t.fg(name)}${dot} ${t.muted(meta)}`, w);
  });
}

/** The phone's meta line for an open file, including when only 200 KB of it is shown. */
export function explorerFileMeta(f: ExplorerFile): string {
  const cut = f.truncated ? (f.tail ? " · last 200 KB" : " · first 200 KB") : "";
  return `${sizeLabel(f.size)} · ${timeAgo(f.mtime)}${cut}`;
}

/** The file's lines as the terminal shows them; a binary or image file says what it is instead. */
export function explorerFileLines(f: ExplorerFile, w: number): string[] {
  if (f.binary) {
    return [t.muted(isImagePath(f.path) ? `Image file (${sizeLabel(f.size)}) — view it on the phone or a computer.` : `Binary file (${sizeLabel(f.size)}). Cannot display as text.`)];
  }
  const text = f.text.replace(/\r\n/g, "\n");
  if (text === "") return [t.muted("(empty file)")];
  return text.replace(/\n$/, "").split("\n").map((l) => clip(l, w));
}
