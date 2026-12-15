// The Markdown files of a project, and the diagram pages archify wrote, to read on a phone: the ones git knows (tracked, or new and
// not ignored). A file is read only if it is in that list, is not a symbolic link, and really lives inside the repository, so the
// browser never names a path of its own.

import { lstatSync, realpathSync } from "node:fs";
import { join, sep } from "node:path";
import { git } from "./git-run.ts";

export const MAX_DOCS = 300;
export const MAX_DOC_BYTES = 200 * 1024;
/** An archify page is one self-contained file that is about 1 MB; half a page cannot run, so a larger one is refused rather than cut. */
export const MAX_PAGE_BYTES = 8 * 1024 * 1024;
const MAX_PAGE_CANDIDATES = 200;
const ARCHIFY_MARK = /<meta\s+name="generator"\s+content="archify/i;

export const isPage = (path: string) => path.endsWith(".html");

export type Doc = { ok: true; text: string; truncated: boolean } | { ok: false; status: number; error: string };

async function isArchifyPage(root: string, path: string): Promise<boolean> {
  try {
    const full = join(root, path);
    if (!lstatSync(full).isFile()) return false;
    return ARCHIFY_MARK.test(new TextDecoder().decode(await Bun.file(full).slice(0, 2048).arrayBuffer()));
  } catch {
    return false;
  }
}

/** Paths relative to the root, the top folder's files first, then by path. */
export async function listDocs(root: string): Promise<string[]> {
  const ls = (...globs: string[]) => git(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...globs]);
  const [md, html] = await Promise.all([ls("*.md", "*.markdown"), ls("*.html")]);
  if (!md.ok) return [];
  // Only html that says archify made it: an app's index.html is not a document to open here.
  const candidates = html.ok ? [...new Set(html.out.split("\0").filter(Boolean))].slice(0, MAX_PAGE_CANDIDATES) : [];
  const pages = (await Promise.all(candidates.map(async (p) => ((await isArchifyPage(root, p)) ? p : "")))).filter(Boolean);
  const paths = [...new Set([...md.out.split("\0").filter(Boolean), ...pages])];
  paths.sort((a, b) => Number(a.includes("/")) - Number(b.includes("/")) || a.localeCompare(b));
  return paths.slice(0, MAX_DOCS);
}

export async function readDoc(root: string, path: string): Promise<Doc> {
  if (!(await listDocs(root)).includes(path)) return { ok: false, status: 404, error: "That is not a Markdown file or diagram page of this project." };
  const full = join(root, path);
  try {
    const st = lstatSync(full);
    if (!st.isFile()) return { ok: false, status: 404, error: "Only plain files are shown." };
    if (!realpathSync(full).startsWith(realpathSync(root) + sep)) return { ok: false, status: 404, error: "That file is outside the project." };
    if (isPage(path)) {
      if (st.size > MAX_PAGE_BYTES) return { ok: false, status: 413, error: "That diagram page is too large to open here." };
      return { ok: true, text: await Bun.file(full).text(), truncated: false };
    }
    const bytes = new Uint8Array(await Bun.file(full).slice(0, MAX_DOC_BYTES).arrayBuffer());
    return { ok: true, text: new TextDecoder().decode(bytes), truncated: st.size > MAX_DOC_BYTES };
  } catch (err) {
    return { ok: false, status: 500, error: `Could not read it: ${(err as Error).message}` };
  }
}
