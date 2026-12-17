// GET /api/console/history?prefix=&limit= -> {commands: string[]}: zsh history lines that continue `prefix` (case-sensitive), most recent first.
// Reading the host's history is not tied to a pane or folder. The commands are never logged.

import { isAuthed } from "./auth.ts";
import { loadHistory, matchPrefix } from "./console-history.ts";
import { MAX_COMMAND_CHARS } from "./console-routes.ts";

const MAX_LIMIT = 50;

export async function handleConsoleHistory(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname !== "/api/console/history" || req.method !== "GET") return null;
  if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const prefix = url.searchParams.get("prefix") ?? "";
  if (prefix.length > MAX_COMMAND_CHARS) return Response.json({ ok: true, commands: [] });
  const asked = Number(url.searchParams.get("limit"));
  const limit = Number.isFinite(asked) && asked >= 1 ? Math.min(Math.floor(asked), MAX_LIMIT) : 5;
  return Response.json({ ok: true, commands: matchPrefix(await loadHistory(), prefix, limit) });
}
