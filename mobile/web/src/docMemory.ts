// The Markdown file open in a project's Docs tab. Docs unmounts whenever the Git view goes to Changes or History, or the
// screen is left, and coming back showed the file list again: a plan read, a change staged, the plan found again by hand.
// The open file is kept per project for as long as a visit still follows (the same wait as a list's place).

import { PLACE_FRESH_MS } from "./scrollMemory.ts";

export const OPEN_DOC_KEY = "em-pi.git.open-docs";

/** Projects kept at once, so a phone that visits many repos does not grow the line without end. */
const KEEP = 20;

type Kept = Record<string, { path: string; at: number }>;

function read(raw: string | null, now: number): Kept {
  if (!raw) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof parsed !== "object" || parsed === null) return {};
  const kept: Kept = {};
  for (const [base, v] of Object.entries(parsed as Record<string, unknown>)) {
    const e = v as { path?: unknown; at?: unknown } | null;
    if (typeof e?.path === "string" && e.path && typeof e.at === "number" && now - e.at <= PLACE_FRESH_MS) kept[base] = { path: e.path, at: e.at };
  }
  return kept;
}

/** The file left open in `base`'s Docs tab, or null when none was or the visit is too old to count. */
export function storedDoc(raw: string | null, base: string, now: number): string | null {
  return read(raw, now)[base]?.path ?? null;
}

/** The stored line after `base` has `path` open (null: closed, so nothing is kept for it); other projects' files stay, the oldest past the cap go. */
export function withDoc(raw: string | null, base: string, path: string | null, now: number): string {
  const kept = read(raw, now);
  delete kept[base];
  if (path) kept[base] = { path, at: now };
  const newest = Object.entries(kept).sort((a, b) => b[1].at - a[1].at).slice(0, KEEP);
  return JSON.stringify(Object.fromEntries(newest));
}

export function recallDoc(base: string): string | null {
  try {
    return storedDoc(localStorage.getItem(OPEN_DOC_KEY), base, Date.now());
  } catch {
    return null;
  }
}

export function rememberDoc(base: string, path: string | null): void {
  try {
    localStorage.setItem(OPEN_DOC_KEY, withDoc(localStorage.getItem(OPEN_DOC_KEY), base, path, Date.now()));
  } catch {}
}

export const gitTabScrollKey = (base: string, tab: "changes" | "history"): string => `git:${base}:${tab}`;
export const docListScrollKey = (base: string): string => `git:${base}:docs`;
export const docScrollKey = (base: string, path: string): string => `git:${base}:doc:${path}`;

/** Which scroll key Docs holds now, or null while loading or showing an HTML page (so `0` never overwrites a saved spot). */
export function docScrollTarget(base: string, open: string | null, loadedPath: string | null, docsLoaded: boolean): string | null {
  if (!docsLoaded) return null;
  if (open === null) return docListScrollKey(base);
  if (open.endsWith(".html") || loadedPath !== open) return null;
  return docScrollKey(base, open);
}
