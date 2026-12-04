// GET /api/sessions/:id?time=<epoch ms> finds the first message at or after that time ({id, at, ts}: open the session `after` that
// cursor); ?span=1 gives the times of the first and last message ({first, last}). A time before the start gives the first
// message and one past the end the last. Needs the write token, like every transcript.

import { agyLineParser } from "./agy-transcript.ts";
import { agySpan, agySpotAtTime } from "./agy-time.ts";
import { requireWrite } from "./auth.ts";
import { findAgyConversation } from "./agy-sessions.ts";
import { claudeLineParser } from "./claude-transcript.ts";
import { findClaudeSession } from "./claude-sessions.ts";
import { resolveOmpChild } from "./omp-subagents.ts";
import { findSessionFile } from "./sessions.ts";
import { spanOf, spotAtTime } from "./transcript-time.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleTime(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/sessions\/([^/]+)$/);
  const time = url.searchParams.get("time");
  const span = url.searchParams.get("span") === "1";
  if (req.method !== "GET" || !m || (time === null && !span)) return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  if (time !== null && !/^\d{1,15}$/.test(time)) return fail(400, "time is milliseconds since 1970.");
  const id = decodeURIComponent(m[1]!);
  const omp = resolveOmpChild(id)?.file ?? findSessionFile(id);
  const claude = omp ? null : findClaudeSession(id);
  if (!omp && !claude && !findAgyConversation(id)) return fail(404, "Session not found.");
  const file = omp ?? claude?.file;
  const parser = claude ? claudeLineParser(id) : agyLineParser(id);
  if (span) {
    const s = file ? await spanOf(file, omp ? undefined : parser) : await agySpan(id, parser);
    return s ? Response.json({ ok: true, ...s }) : fail(404, "This session has no timestamps.");
  }
  const spot = file ? await spotAtTime(file, Number(time), omp ? undefined : parser) : await agySpotAtTime(id, Number(time), parser);
  return spot ? Response.json({ ok: true, ...spot }) : fail(404, "This session has no timestamps.");
}
