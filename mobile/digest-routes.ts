// GET /api/digest: the daily-summary settings. POST /api/digest {enabled, time, tz, budget?} saves them; POST /api/digest/test sends today's summary now.

import { isAuthed, requireWrite } from "./auth.ts";
import { parseDigestInput } from "./digest.ts";
import type { Digest } from "./digest-service.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleDigest(req: Request, url: URL, token: string | null, digest: Digest): Promise<Response | null> {
  if (url.pathname === "/api/digest" && req.method === "GET") {
    if (!isAuthed(req, token)) return fail(401, "unauthorized");
    const { enabled, time, tz, budget, routineBudget } = digest.get();
    return Response.json({ ok: true, enabled, time, tz, budget, routineBudget });
  }
  const test = url.pathname === "/api/digest/test";
  if ((url.pathname !== "/api/digest" && !test) || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  if (test) return Response.json({ ok: true, sent: await digest.sendNow() });
  const input = parseDigestInput(await req.json().catch(() => null));
  if (!input) return fail(400, "Not a valid daily summary setting.");
  const { enabled, time, tz, budget, routineBudget } = digest.save(input);
  return Response.json({ ok: true, enabled, time, tz, budget, routineBudget });
}
