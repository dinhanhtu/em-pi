// GET /api/gemini-notes -> {ok, unread, notes: [{id, at, paneId, project, text, read}]}   newest first, up to 100 from the last week
// GET /api/gemini-notes?count=1 -> {ok, unread}   only counts the waiting files, for the badge the pane list polls every few seconds
// The inbox gemini-mcp keeps for Chat Gemini (~/.config/gemini-mcp/reports; `em report` and the connector's watcher write it).
// POST /api/gemini-notes/unread {id: "read/<file>"} -> {ok}: moves one read note back to waiting, the way Gemini's read_reports moves it to read/.
// POST /api/gemini-notes/delete {id: "read/<file>"} -> {ok}: removes one read note for good (Gemini drops read notes after a week anyway).
// Looking at the inbox never changes what Gemini sees; only those two POSTs do, and only for the one read note the user picked.

import { existsSync, readdirSync, readFileSync, renameSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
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

function load(dir: string, file: string, read: boolean): GeminiNote {
  try {
    const r = JSON.parse(readFileSync(join(dir, file), "utf8")) as { at?: unknown; pane?: unknown; cwd?: unknown; text?: unknown };
    const cwd = typeof r.cwd === "string" && r.cwd ? basename(r.cwd) : null;
    return { id: `${read ? "read/" : ""}${file}`, at: Number(r.at) || 0, paneId: typeof r.pane === "string" ? r.pane : null, project: cwd, text: String(r.text ?? ""), read };
  } catch {
    return { id: `${read ? "read/" : ""}${file}`, at: Number(file.split("-")[0]) || 0, paneId: null, project: null, text: "(unreadable note)", read };
  }
}

export const geminiUnread = (dir: string): number => names(dir).length;

export function geminiNotes(dir: string, now = Date.now()): { unread: number; notes: GeminiNote[] } {
  const unread = names(dir).map((f) => load(dir, f, false));
  const earlier = names(join(dir, "read")).map((f) => load(join(dir, "read"), f, true)).filter((n) => now - n.at <= KEEP_MS);
  const notes = [...unread, ...earlier].sort((a, b) => b.at - a.at).slice(0, MAX_NOTES);
  return { unread: unread.length, notes };
}

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });
const READ_ID = /^read\/([^/\\.][^/\\]*\.json)$/;
type Outcome = { ok: true } | { ok: false; status: number; error: string };

/** Removes one read note for good. Only a file in read/ can go: a waiting note is Gemini's to read first. */
export function deleteRead(dir: string, id: string): Outcome {
  const file = READ_ID.exec(id)?.[1];
  if (!file) return { ok: false, status: 400, error: "That is not a read note." };
  const from = join(dir, "read", file);
  if (!existsSync(from)) return { ok: false, status: 404, error: "That note is already gone." };
  unlinkSync(from);
  return { ok: true };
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
  return { ok: true };
}

export async function handleGeminiNotes(req: Request, url: URL, token: string | null, dir: string = geminiDir()): Promise<Response | null> {
  const change = url.pathname === "/api/gemini-notes/unread" ? markUnread : url.pathname === "/api/gemini-notes/delete" ? deleteRead : null;
  if (change && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const id = ((await req.json().catch(() => null)) as { id?: unknown } | null)?.id;
    const r: Outcome = typeof id === "string" ? change(dir, id) : { ok: false, status: 400, error: "Send the note's id." };
    return r.ok ? Response.json({ ok: true }) : fail(r.status, r.error);
  }
  if (url.pathname !== "/api/gemini-notes" || req.method !== "GET") return null;
  if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  if (url.searchParams.get("count") === "1") return Response.json({ ok: true, unread: geminiUnread(dir) });
  return Response.json({ ok: true, ...geminiNotes(dir) });
}
