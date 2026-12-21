// Pure helpers for the Explorer view: breadcrumbs, filtering, and filename splitting. Kept out of components for bun tests.

import { filterWords } from "./logic.ts";

export interface ExplorerEntry {
  name: string;
  path: string;
  kind: "dir" | "file";
  size: number;
  mtime: number;
  symlink?: boolean;
}

export interface ExplorerDir {
  root: string;
  rootName: string;
  path: string;
  entries: ExplorerEntry[];
  truncated: boolean;
}

export interface ExplorerFile {
  path: string;
  name: string;
  size: number;
  mtime: number;
  binary: boolean;
  text: string;
  truncated: boolean;
  /** The text is the end of a file too long to show whole. */
  tail: boolean;
}

export interface Crumb {
  label: string;
  path: string;
}

/** Breadcrumb segments from the project root down to `relPath`. */
export function explorerCrumbs(rootName: string, relPath: string): Crumb[] {
  const crumbs: Crumb[] = [{ label: rootName || "/", path: "" }];
  const parts = relPath.split("/").filter(Boolean);
  let acc = "";
  for (const part of parts) {
    acc = acc ? `${acc}/${part}` : part;
    crumbs.push({ label: part, path: acc });
  }
  return crumbs;
}

/** Parent relative path, or null when already at the project root. */
export function parentDirPath(relPath: string): string | null {
  const parts = relPath.split("/").filter(Boolean);
  if (parts.length === 0) return null;
  return parts.slice(0, -1).join("/");
}

/** The file's full path on the host, for pasting into a message to an agent that may run elsewhere than the project folder. */
export const absolutePath = (root: string, relPath: string): string => (relPath ? `${root.replace(/\/+$/, "")}/${relPath}` : root);

/** Entries whose name contains every typed word (any case, any order). */
export function filterExplorerEntries(entries: ExplorerEntry[], query: string): ExplorerEntry[] {
  return filterWords(entries, query, (e) => e.name);
}

/** The folder to step into when a folder holds nothing else (a Java package chain), so one tap reaches the first real contents. */
export function soleChildDir(res: ExplorerDir): string | null {
  const only = res.entries.length === 1 && !res.truncated ? res.entries[0]! : null;
  return only?.kind === "dir" ? only.path : null;
}

/** Whether git reports the file, or something inside the folder, as changed. A path ending in "/" is a new folder git listed whole. */
export function isChanged(paths: string[], entry: Pick<ExplorerEntry, "path" | "kind">): boolean {
  return paths.some((p) => p === entry.path || p.startsWith(`${entry.path}/`) || (p.endsWith("/") && entry.path.startsWith(p)));
}

/** The changed paths as rows to tap, alphabetical; a new folder (ending in "/") is a folder row. `more` counts those cut past `max`. */
export function changedRows(paths: string[], max = 60): { rows: { path: string; kind: "dir" | "file" }[]; more: number } {
  const rows = [...paths].sort().map((p) => (p.endsWith("/") ? { path: p.slice(0, -1), kind: "dir" as const } : { path: p, kind: "file" as const }));
  return { rows: rows.slice(0, max), more: Math.max(0, rows.length - max) };
}

/** Where the files opened in a project are kept. Before the project's folder is known the list is a different one that is never written, so no pane's list shows up under the wrong project. */
export const explorerRecentKey = (root: string | null): string => `explorer-recent-${root ?? "pending"}`;

/** The newest few files to offer again; a file name shared by two of them shows with its folder, so the chips tell them apart. */
export function recentFileChips(paths: string[], max = 5): { path: string; label: string }[] {
  const picked = paths.slice(0, max);
  const base = (p: string) => p.slice(p.lastIndexOf("/") + 1);
  return picked.map((path) => ({ path, label: picked.filter((p) => base(p) === base(path)).length > 1 ? path : base(path) }));
}

export type ExplorerOrder = "name" | "newest" | "largest";

/**
 * Folders stay first; by "newest" each group runs from the latest change, so a log folder opens on its freshest file.
 * By "largest" the files run from the biggest down, to find what fills a folder; folders have no size here, so they stay by name.
 * The listing arrives by name, and the sort is stable, so equal sizes stay by name.
 */
export function sortExplorerEntries(entries: ExplorerEntry[], order: ExplorerOrder): ExplorerEntry[] {
  if (order === "name") return entries;
  const bigger = order === "largest";
  return [...entries].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "dir" ? -1 : 1;
    if (bigger) return a.kind === "dir" ? 0 : b.size - a.size;
    return b.mtime - a.mtime;
  });
}

/** Splits a filename into stem and extension so CSS truncation can keep the extension visible. */
export function splitFileName(name: string): { stem: string; ext: string } {
  const dot = name.lastIndexOf(".");
  if (dot <= 0 || dot === name.length - 1) return { stem: name, ext: "" };
  return { stem: name.slice(0, dot), ext: name.slice(dot) };
}

export const isMarkdownPath = (path: string): boolean => /\.(md|markdown)$/i.test(path);
export const isImagePath = (path: string): boolean => /\.(png|jpe?g|gif|webp|avif|bmp|ico)$/i.test(path);

/** The name a folder's scroll place is kept under, or null while the list is not what is on screen (a file is open, or the
 * tapped folder has not loaded yet), so a file opens at its top and a folder never records the clamped top of an empty list. */
export function explorerScrollKey(id: string, dirPath: string, fileOpen: boolean, listing: boolean): string | null {
  return fileOpen || !listing ? null : `explorer:${id}:${dirPath}`;
}

/** The file route's address for its whole bytes: "download" saves them, "inline" shows an image in the page. */
export const explorerFileHref = (base: string, path: string, mode: "download" | "inline"): string =>
  `${base}/file?path=${encodeURIComponent(path)}&${mode}=1`;

/** The listing to show while `wantedPath` loads: nothing until `loadedPath` catches up, so a tap never lands on a row of the folder just left. */
export function entriesForPath(dir: ExplorerDir | null, loadedPath: string | null, wantedPath: string): ExplorerEntry[] {
  return dir && loadedPath === wantedPath ? dir.entries : [];
}
