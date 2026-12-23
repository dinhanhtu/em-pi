// A pane's project documents in the text client: the Markdown files the phone's Docs chip lists (the ones git knows), read as
// formatted text. The diagram pages archify writes are HTML for a browser, so they stay on the phone and the list says how many.

import { isPage } from "../git-docs.ts";
import { markdownLines } from "./markdown.ts";
import { PALETTE, paintRow, selectRow, t } from "./theme.ts";
import { clip } from "./term.ts";
import { windowStart } from "./views.ts";

export interface DocFile {
  path: string;
  text: string;
  truncated: boolean;
  from: number;
  at?: number;
}

export interface DocsState {
  docs: string[];
  /** Diagram pages the server listed that are not shown here. */
  pages: number;
  sel: number;
  doc: DocFile | null;
}

const base = (id: string) => `/api/panes/${encodeURIComponent(id)}/git`;

export const docsPath = (id: string): string => `${base(id)}/docs`;
export const docPath = (id: string, path: string): string => `${base(id)}/doc?path=${encodeURIComponent(path)}`;

/** The list as the server answered it, with the pages set aside; the cursor stays where it was when the same file is still there. */
export function startDocs(paths: string[], keep?: { docs: string[]; sel: number }): Pick<DocsState, "docs" | "pages" | "sel"> {
  const docs = paths.filter((p) => !isPage(p));
  const was = keep?.docs[keep.sel];
  const at = was === undefined ? -1 : docs.indexOf(was);
  return { docs, pages: paths.length - docs.length, sel: at >= 0 ? at : 0 };
}

/** One row a document, its folder dimmed before the file name, with the cursor's row marked. */
export function docsLines(s: DocsState, rows: number, w: number): string[] {
  const note = s.pages ? [t.muted(`  ${s.pages} diagram page${s.pages === 1 ? "" : "s"} open on the phone.`)] : [];
  if (!s.docs.length) return [t.muted("  No Markdown files in this project."), ...note];
  const room = Math.max(1, rows - note.length);
  const first = windowStart(s.sel, s.docs.length, room, 1);
  const shown = s.docs.slice(first, first + room).map((p, n) => {
    const cut = p.lastIndexOf("/") + 1;
    return selectRow(`${t.muted(p.slice(0, cut))}${t.fg(p.slice(cut))}`, first + n === s.sel, w);
  });
  return [...shown, ...note];
}

/** A document laid out for the screen; a file the server cut says so at the end. */
export function docLines(d: Pick<DocFile, "text" | "truncated">, w: number): string[] {
  const body = markdownLines(d.text, w);
  if (!d.text.trim()) return [t.muted("This file is empty.")];
  return d.truncated ? [...body, t.cyan("… cut here; the rest is on the phone and in the terminal.")] : body;
}

export const docsHead = (title: string, s: DocsState, w: number): string =>
  paintRow(`${t.blue("▎")} ${t.bold(s.doc ? clip(s.doc.path, Math.max(10, w - 12)) : title)} ${t.muted(s.doc ? "· docs" : `· docs (${s.docs.length})`)}`, w, PALETTE.brushedTitanium);
