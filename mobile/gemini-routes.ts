// GET /api/gemini-notes -> {ok, unread, notes: [{id, at, paneId, project, text, read, readAt}]}   newest first, up to 100 from the last week; readAt (ms) is when a read note moved into read/
// GET /api/gemini-notes?count=1 -> {ok, unread}   only counts the waiting files, for the badge the pane list polls every few seconds
// The inbox gemini-mcp keeps for Chat Gemini (~/.config/gemini-mcp/reports; `em report` and the connector's watcher write it).
// POST /api/gemini-notes/unread {id: "read/<file>"} -> {ok}: moves one read note back to waiting, the way Gemini's read_reports moves it to read/.
// POST /api/gemini-notes/read {id: "<file>"} -> {ok}: moves one waiting note to read/, as Gemini's read_reports would have after showing it.
// POST /api/gemini-notes/delete {id: "<file>" | "read/<file>"} -> {ok, undo}: takes one note out of the inbox, waiting or read.
// POST /api/gemini-notes/delete-many {ids: ["<file>" | "read/<file>", ...]} -> {ok, removed, undo}: the same for the notes the user was looking at; a bad id refuses the whole batch.
// A deleted note waits a minute in reports/.trash/<undo>/ (Gemini's reader skips it) and is then gone for good;
// POST /api/gemini-notes/undo {undo} -> {ok, restored} puts that batch back where it was, as long as the minute has not passed.
// Looking at the inbox never changes what Gemini sees; only these POSTs do, and only for the notes the user picked.

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { isAuthed, requireWrite } from "./auth.ts";

const MAX_NOTES = 100;
const KEEP_MS = 7 * 24 * 3600 * 1000;

export interface GeminiNote {
  id: string;
  at: number;
  paneId: string | null;
  project: string | null;
  text: string;
  read: boolean;
  /** When Gemini read it, for a read note: the time the file moved into read/ (its inode change time). Null for a waiting note. */
  readAt: number | null;
}

export const geminiDir = (): string => process.env.GEMINI_MCP_REPORTS ?? join(homedir(), ".config/gemini-mcp/reports");

/** A note is complete or absent: a dotfile is one still being written. */
function names(dir: string): string[] {
  try {
    return readdirSync(dir).filter((f) => f.endsWith(".json") && !f.startsWith("."));
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

/** Read times a file's change time cannot give any more: a note brought back by Undo was moved again, so its original time is kept here (read/.read-times.json, which Gemini's reader never lists). */
const TIMES = ".read-times.json";

function savedTimes(dir: string): Record<string, number> {
  try {
    const m = JSON.parse(readFileSync(join(dir, "read", TIMES), "utf8")) as Record<string, unknown>;
    return Object.fromEntries(Object.entries(m).filter(([, v]) => typeof v === "number" && Number.isFinite(v))) as Record<string, number>;
  } catch {
    return {};
  }
}

/** Writes the saved times, keeping only notes still in read/; nothing is written when there is nothing to keep and nothing was there. */
function saveTimes(dir: string, times: Record<string, number>): void {
  const keep = Object.fromEntries(Object.entries(times).filter(([f]) => existsSync(join(dir, "read", f))));
  const file = join(dir, "read", TIMES);
  if (!Object.keys(keep).length && !existsSync(file)) return;
  mkdirSync(join(dir, "read"), { recursive: true });
  const tmp = `${file}.part`;
  writeFileSync(tmp, JSON.stringify(keep));
  renameSync(tmp, file);
}

/** When a read note was read: the time saved for it, else the file's change time, which the move into read/ set. */
function readTime(dir: string, file: string, times: Record<string, number>): number | null {
  if (times[file] !== undefined) return times[file];
  try {
    return Math.round(statSync(join(dir, file)).ctimeMs);
  } catch {
    return null;
  }
}

function load(dir: string, file: string, read: boolean, times: Record<string, number> = {}): GeminiNote {
  const readAt = read ? readTime(dir, file, times) : null;
  try {
    const r = JSON.parse(readFileSync(join(dir, file), "utf8")) as { at?: unknown; pane?: unknown; cwd?: unknown; text?: unknown };
    const cwd = typeof r.cwd === "string" && r.cwd ? basename(r.cwd) : null;
    return { id: `${read ? "read/" : ""}${file}`, at: Number(r.at) || 0, paneId: typeof r.pane === "string" ? r.pane : null, project: cwd, text: String(r.text ?? ""), read, readAt };
  } catch {
    return { id: `${read ? "read/" : ""}${file}`, at: Number(file.split("-")[0]) || 0, paneId: null, project: null, text: "(unreadable note)", read, readAt };
  }
}

export const geminiUnread = (dir: string): number => names(dir).length;

export function geminiNotes(dir: string, now = Date.now()): { unread: number; notes: GeminiNote[] } {
  const unread = names(dir).map((f) => load(dir, f, false));
  const times = savedTimes(dir);
  const earlier = names(join(dir, "read")).map((f) => load(join(dir, "read"), f, true, times)).filter((n) => now - n.at <= KEEP_MS);
  const notes = [...unread, ...earlier].sort((a, b) => b.at - a.at).slice(0, MAX_NOTES);
  return { unread: unread.length, notes };
}

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });
const READ_ID = /^read\/([^/\\.][^/\\]*\.json)$/;
const NOTE_ID = /^(read\/)?([^/\\.][^/\\]*\.json)$/;
const WAITING_ID = /^[^/\\.][^/\\]*\.json$/;
type Outcome = { ok: true; undo?: string } | { ok: false; status: number; error: string };

const TRASH = ".trash";
const BATCH = /^([0-9]+)-[0-9a-f]{8}$/;
export const UNDO_MS = 60_000;
const newBatch = (now: number): string => `${now}-${crypto.randomUUID().slice(0, 8)}`;

/** Drops the deleted notes whose minute to undo is over (and anything else that does not belong in the trash). */
export function purgeTrash(dir: string, now = Date.now()): void {
  let batches: string[];
  try {
    batches = readdirSync(join(dir, TRASH));
  } catch {
    return;
  }
  for (const b of batches) {
    const m = BATCH.exec(b);
    if (!m || now - Number(m[1]) > UNDO_MS) rmSync(join(dir, TRASH, b), { recursive: true, force: true });
  }
}

/** Takes one note out of the inbox, as it was listed: a waiting note ("<file>") or a read one ("read/<file>"). A dotfile is a note still being written and is never named. */
export function deleteNote(dir: string, id: string, batch = newBatch(Date.now())): Outcome {
  const m = NOTE_ID.exec(id);
  if (!m) return { ok: false, status: 400, error: "That is not a note." };
  const name = m[2] ?? "";
  const from = join(dir, m[1] ? "read" : "", name);
  if (!existsSync(from)) return { ok: false, status: 404, error: "That note is already gone." };
  const to = join(dir, TRASH, batch, m[1] ? "read" : "", name);
  mkdirSync(dirname(to), { recursive: true });
  const readAt = m[1] ? readTime(join(dir, "read"), name, savedTimes(dir)) : null;
  renameSync(from, to);
  if (readAt !== null) writeFileSync(`${to}.readat`, String(readAt)); // Undo moves the file again, so its change time would no longer say when it was read
  return { ok: true, undo: batch };
}

/** Deletes the listed notes as one batch; one that is already gone is skipped, but one that is not a note refuses the lot before any goes. */
export function deleteMany(dir: string, ids: unknown): { ok: true; removed: number; undo?: string } | { ok: false; status: number; error: string } {
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== "string" || !NOTE_ID.test(id))) return { ok: false, status: 400, error: "Send the ids of notes." };
  const batch = newBatch(Date.now());
  let removed = 0;
  for (const id of new Set(ids as string[])) if (deleteNote(dir, id, batch).ok) removed++;
  return removed ? { ok: true, removed, undo: batch } : { ok: true, removed };
}

/** Puts a deleted batch back where it was; a note whose name has been taken meanwhile stays gone. */
export function undoDelete(dir: string, batch: unknown): { ok: true; restored: number } | { ok: false; status: number; error: string } {
  if (typeof batch !== "string" || !BATCH.test(batch)) return { ok: false, status: 400, error: "Send the undo id." };
  const src = join(dir, TRASH, batch);
  if (!existsSync(src)) return { ok: false, status: 404, error: "Too late to undo." };
  let restored = 0;
  const times = savedTimes(dir);
  let timesChanged = false;
  for (const sub of ["", "read"]) {
    for (const f of names(join(src, sub))) {
      const to = join(dir, sub, f);
      if (existsSync(to)) continue;
      mkdirSync(join(dir, sub), { recursive: true });
      renameSync(join(src, sub, f), to);
      restored++;
      if (sub) {
        const at = Number(readTextOr(join(src, sub, `${f}.readat`)));
        if (at > 0) {
          times[f] = at;
          timesChanged = true;
        }
      }
    }
  }
  if (timesChanged) saveTimes(dir, times);
  rmSync(src, { recursive: true, force: true });
  return { ok: true, restored };
}

/** Moves one read note back next to the unread ones; the note keeps its name, so it sorts where it was written. */
export function markUnread(dir: string, id: string): Outcome {
  const file = READ_ID.exec(id)?.[1];
  if (!file) return { ok: false, status: 400, error: "That is not a read note." };
  const from = join(dir, "read", file);
  const to = join(dir, file);
  if (!existsSync(from)) return { ok: false, status: 404, error: "That note is already waiting, or has been removed." };
  if (existsSync(to)) return { ok: false, status: 409, error: "A waiting note with that name exists already." };
  renameSync(from, to);
  const times = savedTimes(dir);
  if (times[file] !== undefined) {
    delete times[file]; // when Gemini reads it again, that is a new read time
    saveTimes(dir, times);
  }
  return { ok: true };
}

/** Moves one waiting note into read/, the way Gemini's reader does after showing it; the note keeps its name. It can be brought back with markUnread. */
export function markRead(dir: string, id: string): Outcome {
  if (!WAITING_ID.test(id)) return { ok: false, status: 400, error: "That is not a waiting note." };
  const from = join(dir, id);
  const to = join(dir, "read", id);
  if (!existsSync(from)) return { ok: false, status: 404, error: "That note is already read, or has been removed." };
  if (existsSync(to)) return { ok: false, status: 409, error: "A read note with that name exists already." };
  mkdirSync(join(dir, "read"), { recursive: true });
  renameSync(from, to);
  return { ok: true };
}

const readTextOr = (path: string): string => {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return "";
  }
};

/** After a delete: the trash is swept now and again once the undo minute is over, so a deleted note never lingers on a quiet server. */
function sweepSoon(dir: string): void {
  purgeTrash(dir);
  setTimeout(() => purgeTrash(dir), UNDO_MS + 1000).unref();
}

export async function handleGeminiNotes(req: Request, url: URL, token: string | null, dir: string = geminiDir()): Promise<Response | null> {
  if (url.pathname === "/api/gemini-notes/delete-many" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const ids = ((await req.json().catch(() => null)) as { ids?: unknown } | null)?.ids;
    const r = deleteMany(dir, ids);
    if (r.ok) sweepSoon(dir);
    return r.ok ? Response.json(r) : fail(r.status, r.error);
  }
  if (url.pathname === "/api/gemini-notes/undo" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    purgeTrash(dir);
    const r = undoDelete(dir, ((await req.json().catch(() => null)) as { undo?: unknown } | null)?.undo);
    return r.ok ? Response.json(r) : fail(r.status, r.error);
  }
  const change = url.pathname === "/api/gemini-notes/unread" ? markUnread : url.pathname === "/api/gemini-notes/read" ? markRead : url.pathname === "/api/gemini-notes/delete" ? deleteNote : null;
  if (change && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const id = ((await req.json().catch(() => null)) as { id?: unknown } | null)?.id;
    const r: Outcome = typeof id === "string" ? change(dir, id) : { ok: false, status: 400, error: "Send the note's id." };
    if (r.ok && change === deleteNote) sweepSoon(dir);
    return r.ok ? Response.json(r) : fail(r.status, r.error);
  }
  if (url.pathname !== "/api/gemini-notes" || req.method !== "GET") return null;
  if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  if (url.searchParams.get("count") === "1") return Response.json({ ok: true, unread: geminiUnread(dir) });
  return Response.json({ ok: true, ...geminiNotes(dir) });
}
