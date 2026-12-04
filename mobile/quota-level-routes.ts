// GET /api/quota/level: {level, levels}, the percent left at which a quota warning is pushed. POST {level} sets it.

import { isAuthed, requireWrite } from "./auth.ts";
import { LEVELS, readLevel, saveLevel, validLevel } from "./quota-level.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleQuotaLevel(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname !== "/api/quota/level") return null;
  if (req.method === "GET") {
    if (!isAuthed(req, token)) return fail(401, "unauthorized");
    return Response.json({ ok: true, level: readLevel(), levels: LEVELS });
  }
  if (req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const body = (await req.json().catch(() => null)) as { level?: unknown } | null;
  if (!validLevel(body?.level)) return fail(400, `The level is one of ${LEVELS.join(", ")} (percent left).`);
  saveLevel(body.level);
  return Response.json({ ok: true, level: body.level, levels: LEVELS });
}
