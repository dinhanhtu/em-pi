// The Markdown files of a project, to read on a phone: the ones git knows (tracked, or new and not ignored). A file is read only
// if it is in that list, is not a symbolic link, and really lives inside the repository, so the browser never names a path of its own.

import { lstatSync, realpathSync } from "node:fs";
import { join, sep } from "node:path";
import { git } from "./git-run.ts";

export const MAX_DOCS = 300;
export const MAX_DOC_BYTES = 200 * 1024;

export type Doc = { ok: true; text: string; truncated: boolean } | { ok: false; status: number; error: string };

/** Paths relative to the root, the top folder's files first, then by path. */
export async function listDocs(root: string): Promise<string[]> {
  const r = await git(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "*.md", "*.markdown"]);
  if (!r.ok) return [];
  const paths = [...new Set(r.out.split("\0").filter(Boolean))];
  paths.sort((a, b) => Number(a.includes("/")) - Number(b.includes("/")) || a.localeCompare(b));
  return paths.slice(0, MAX_DOCS);
}

export async function readDoc(root: string, path: string): Promise<Doc> {
  if (!(await listDocs(root)).includes(path)) return { ok: false, status: 404, error: "That is not a Markdown file of this project." };
  const full = join(root, path);
  try {
    const st = lstatSync(full);
    if (!st.isFile()) return { ok: false, status: 404, error: "Only plain files are shown." };
    if (!realpathSync(full).startsWith(realpathSync(root) + sep)) return { ok: false, status: 404, error: "That file is outside the project." };
    const bytes = new Uint8Array(await Bun.file(full).slice(0, MAX_DOC_BYTES).arrayBuffer());
    return { ok: true, text: new TextDecoder().decode(bytes), truncated: st.size > MAX_DOC_BYTES };
  } catch (err) {
    return { ok: false, status: 500, error: `Could not read it: ${(err as Error).message}` };
  }
}
