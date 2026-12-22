// GET /api/compactions?days=30 -> {ok, summary}: what each kind of context compaction freed and how soon the room filled again.

import { isAuthed } from "./auth.ts";
import { compactionSummary } from "./compaction-scan.ts";

export async function handleCompactions(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname !== "/api/compactions" || req.method !== "GET") return null;
  if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const days = Math.min(90, Math.max(1, Math.floor(Number(url.searchParams.get("days"))) || 30));
  return Response.json({ ok: true, summary: await compactionSummary(days) });
}
