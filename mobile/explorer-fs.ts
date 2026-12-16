// Read-only folder and file listing for a pane's working directory.
// Every path is kept inside the project's realpath so `..` segments or symlinks out of the folder are refused.

import { lstatSync, readdirSync, realpathSync, statSync } from "node:fs";
import { basename, join, sep } from "node:path";

export const MAX_EXPLORER_ENTRIES = 1000;
export const MAX_EXPLORER_BYTES = 200 * 1024;

export interface ExplorerEntry {
  name: string;
  path: string;
  kind: "dir" | "file";
  size: number;
  mtime: number;
  symlink?: boolean;
}

export type ExplorerDirResult =
  | { ok: true; root: string; rootName: string; path: string; entries: ExplorerEntry[]; truncated: boolean }
  | { ok: false; status: number; error: string };

export type ExplorerFileResult =
  | { ok: true; path: string; name: string; size: number; mtime: number; binary: boolean; text: string; truncated: boolean; tail: boolean }
  | { ok: false; status: number; error: string };

type Resolved =
  | { ok: true; rootReal: string; full: string; fullReal: string; cleanPath: string; parts: string[] }
  | { ok: false; status: number; error: string };

function resolveInside(root: string, relPath: string): Resolved {
  if (relPath.includes("\0")) return { ok: false, status: 400, error: "Invalid path." };
  if (relPath.startsWith("/") || relPath.startsWith("\\")) return { ok: false, status: 400, error: "Path must be relative." };
  const parts = relPath.split("/").filter(Boolean);
  if (parts.some((p) => p === "." || p === "..")) return { ok: false, status: 400, error: "Invalid path." };

  let rootReal: string;
  try {
    rootReal = realpathSync(root);
  } catch {
    return { ok: false, status: 404, error: "Project folder does not exist." };
  }
  const full = parts.length > 0 ? join(rootReal, ...parts) : rootReal;
  let fullReal: string;
  try {
    lstatSync(full);
    fullReal = realpathSync(full);
  } catch {
    return { ok: false, status: 404, error: "Path not found." };
  }
  if (fullReal !== rootReal && !fullReal.startsWith(rootReal + sep)) {
    return { ok: false, status: 404, error: "That path is outside the project." };
  }
  return { ok: true, rootReal, full, fullReal, cleanPath: parts.join("/"), parts };
}

export function listExplorerDir(root: string, relPath = ""): ExplorerDirResult {
  const res = resolveInside(root, relPath);
  if (!res.ok) return res;
  try {
    if (!statSync(res.fullReal).isDirectory()) return { ok: false, status: 400, error: "Not a folder." };
    const dirents = readdirSync(res.fullReal, { withFileTypes: true });
    const entries: ExplorerEntry[] = [];
    for (const d of dirents) {
      const entryPath = join(res.fullReal, d.name);
      try {
        const lst = lstatSync(entryPath);
        const symlink = lst.isSymbolicLink();
        let kind: "dir" | "file" = d.isDirectory() ? "dir" : "file";
        let st = lst;
        if (symlink) {
          try {
            const targetReal = realpathSync(entryPath);
            const targetStat = statSync(entryPath);
            const inside = targetReal === res.rootReal || targetReal.startsWith(res.rootReal + sep);
            if (inside && targetStat.isDirectory()) kind = "dir";
            st = targetStat;
          } catch {
            // Broken symlink: keep as a file entry with lstat metadata.
          }
        }
        entries.push({
          name: d.name,
          path: res.cleanPath ? `${res.cleanPath}/${d.name}` : d.name,
          kind,
          size: kind === "dir" ? 0 : st.size,
          mtime: Math.floor(st.mtimeMs),
          ...(symlink ? { symlink: true } : {}),
        });
      } catch {
        // Entry disappeared mid-scan.
      }
    }
    entries.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "dir" ? -1 : 1;
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    });
    const truncated = entries.length > MAX_EXPLORER_ENTRIES;
    return {
      ok: true,
      root,
      rootName: basename(root) || root,
      path: res.cleanPath,
      entries: truncated ? entries.slice(0, MAX_EXPLORER_ENTRIES) : entries,
      truncated,
    };
  } catch (err) {
    return { ok: false, status: 500, error: `Could not read folder: ${(err as Error).message}` };
  }
}

export type ExplorerDownloadResult =
  | { ok: true; file: string; name: string; size: number }
  | { ok: false; status: number; error: string };

/** The real path of a plain file inside the project, for streaming it whole (an APK, an archive, any binary). */
export function resolveExplorerDownload(root: string, relPath: string): ExplorerDownloadResult {
  if (!relPath.trim()) return { ok: false, status: 400, error: "Give a file path." };
  const res = resolveInside(root, relPath);
  if (!res.ok) return res;
  try {
    const st = statSync(res.fullReal);
    if (!st.isFile()) return { ok: false, status: 400, error: "Only plain files can be downloaded." };
    return { ok: true, file: res.fullReal, name: basename(res.cleanPath), size: st.size };
  } catch (err) {
    return { ok: false, status: 500, error: `Could not read file: ${(err as Error).message}` };
  }
}

/** The last `MAX_EXPLORER_BYTES` of a file from its first whole line, so a log's newest lines can be read. */
function tailText(bytes: Uint8Array): string {
  const nl = bytes.indexOf(10);
  return new TextDecoder().decode(nl >= 0 && nl < bytes.length - 1 ? bytes.subarray(nl + 1) : bytes);
}

/** With `tail`, a file over the limit is read from its end instead of its start. */
export async function readExplorerFile(root: string, relPath: string, tail = false): Promise<ExplorerFileResult> {
  if (!relPath.trim()) return { ok: false, status: 400, error: "Give a file path." };
  const res = resolveInside(root, relPath);
  if (!res.ok) return res;
  try {
    const st = statSync(res.fullReal);
    if (!st.isFile()) return { ok: false, status: 400, error: "Only plain files can be opened." };
    const fromEnd = tail && st.size > MAX_EXPLORER_BYTES;
    const slice = Bun.file(res.fullReal).slice(fromEnd ? st.size - MAX_EXPLORER_BYTES : 0, fromEnd ? st.size : MAX_EXPLORER_BYTES);
    const bytes = new Uint8Array(await slice.arrayBuffer());
    const binary = bytes.subarray(0, 4096).includes(0);
    return {
      ok: true,
      path: res.cleanPath,
      name: basename(res.cleanPath),
      size: st.size,
      mtime: Math.floor(st.mtimeMs),
      binary,
      text: binary ? "" : fromEnd ? tailText(bytes) : new TextDecoder().decode(bytes),
      truncated: !binary && st.size > MAX_EXPLORER_BYTES,
      tail: fromEnd && !binary,
    };
  } catch (err) {
    return { ok: false, status: 500, error: `Could not read file: ${(err as Error).message}` };
  }
}
