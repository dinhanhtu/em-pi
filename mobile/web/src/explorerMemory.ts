// The folder and file open in a pane's Explorer. Leaving to the pane (to send what a file showed) or to another screen
// dropped the view, and the way back started at the project root again: the same folders tapped down to the same file.
// The place is kept per pane for as long as a visit still follows (the same wait as a list's place).

import type { ExplorerOrder } from "./explorerLogic.ts";
import { PLACE_FRESH_MS } from "./scrollMemory.ts";

export const EXPLORER_PLACE_KEY = "em-pi.explorer.place";

/** Panes kept at once, so a phone that visits many projects does not grow the line without end. */
const KEEP = 20;

export interface ExplorerPlace {
  dir: string;
  file: string | null;
}

type Kept = Record<string, ExplorerPlace & { at: number }>;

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
  for (const [id, v] of Object.entries(parsed as Record<string, unknown>)) {
    const e = v as { dir?: unknown; file?: unknown; at?: unknown } | null;
    if (typeof e?.dir !== "string" || typeof e.at !== "number" || now - e.at > PLACE_FRESH_MS) continue;
    kept[id] = { dir: e.dir, file: typeof e.file === "string" && e.file ? e.file : null, at: e.at };
  }
  return kept;
}

/** Where `id`'s Explorer was left, or the project root when nothing is kept or the visit is too old to count. */
export function storedPlace(raw: string | null, id: string, now: number): ExplorerPlace {
  const e = read(raw, now)[id];
  return e ? { dir: e.dir, file: e.file } : { dir: "", file: null };
}

/** The stored line after `id` is at `place`; the root with no file keeps nothing, other panes stay, the oldest past the cap go. */
export function withPlace(raw: string | null, id: string, place: ExplorerPlace, now: number): string {
  const kept = read(raw, now);
  delete kept[id];
  if (place.dir || place.file) kept[id] = { ...place, at: now };
  const newest = Object.entries(kept).sort((a, b) => b[1].at - a[1].at).slice(0, KEEP);
  return JSON.stringify(Object.fromEntries(newest));
}

export const EXPLORER_SORT_KEY = "em-pi.explorer.sort";

/** The kept order; anything else reads as by name. */
export const storedSort = (raw: string | null): ExplorerOrder => (raw === "newest" || raw === "largest" ? raw : "name");

export function recallSort(): ExplorerOrder {
  try {
    return storedSort(localStorage.getItem(EXPLORER_SORT_KEY));
  } catch {
    return "name";
  }
}

export function rememberSort(order: ExplorerOrder): void {
  try {
    localStorage.setItem(EXPLORER_SORT_KEY, order);
  } catch {}
}

export const EXPLORER_WRAP_KEY = "em-pi.explorer.wrap";

/** Long lines wrap only when the phone chose so; a log's lines stay whole by default. */
export const storedWrap = (raw: string | null): boolean => raw === "1";

export function recallWrap(): boolean {
  try {
    return storedWrap(localStorage.getItem(EXPLORER_WRAP_KEY));
  } catch {
    return false;
  }
}

export function rememberWrap(wrap: boolean): void {
  try {
    localStorage.setItem(EXPLORER_WRAP_KEY, wrap ? "1" : "0");
  } catch {}
}

export function recallPlace(id: string): ExplorerPlace {
  try {
    return storedPlace(localStorage.getItem(EXPLORER_PLACE_KEY), id, Date.now());
  } catch {
    return { dir: "", file: null };
  }
}

export function rememberPlace(id: string, place: ExplorerPlace): void {
  try {
    localStorage.setItem(EXPLORER_PLACE_KEY, withPlace(localStorage.getItem(EXPLORER_PLACE_KEY), id, place, Date.now()));
  } catch {}
}
