// Turns a project path a reply names in `code` into a tap that opens it in the pane's Explorer.

import { parseHash } from "./hash.ts";

/** A bare file name (no folder) is only taken for a path with one of these endings, so `e.g.` or `example.com` stay text. */
const BARE_EXT = /\.(?:ts|tsx|js|jsx|mjs|json|md|java|kt|kts|css|html|rs|py|sh|ya?ml|toml|xml|txt|lock|apk|png|jpe?g|svg|log)$/i;
const SEGMENT = /^[\w@+.-]+$/;

export interface CodePath {
  /** Relative to the project root. */
  path: string;
  dir: boolean;
}

/** The path an inline `code` span names, or null. It is relative to the project root, or absolute when it starts with `/`; `relativeTo` tells whether
 * an absolute one lies in the project. A trailing `:12` or `:12:3` is a line, dropped. */
export function pathOfCode(code: string): CodePath | null {
  let s = code.trim().replace(/^\.\//, "").replace(/:\d+(?::\d+)?$/, "");
  const dir = s.endsWith("/");
  if (dir) s = s.slice(0, -1);
  if (!s || s.length > 300) return null;
  const abs = s.startsWith("/");
  const parts = (abs ? s.slice(1) : s).split("/");
  if (!parts.every((p) => SEGMENT.test(p) && p !== "." && p !== "..")) return null;
  if (!abs && parts.length === 1 && (dir || !BARE_EXT.test(s))) return null;
  // A last segment with no dot and no trailing slash is as likely a command or a flag value as a file.
  if (!dir && !parts[parts.length - 1]!.includes(".")) return null;
  return { path: s, dir };
}

/** The pane whose chat is on screen, the only place a path can be opened for. */
export function chatPane(hash: string): string | null {
  const r = parseHash(hash);
  return r.name === "pane" ? r.id : null;
}

/** An absolute path as the project's own, or null when it lies outside `root`. */
export function relativeTo(root: string, p: CodePath): CodePath | null {
  if (!p.path.startsWith("/")) return p;
  const base = root.replace(/\/+$/, "");
  if (p.path === base) return { path: "", dir: true };
  return p.path.startsWith(`${base}/`) ? { path: p.path.slice(base.length + 1), dir: p.dir } : null;
}
