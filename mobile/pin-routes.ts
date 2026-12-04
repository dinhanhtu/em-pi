// GET /api/pins?session=<id> lists a session's pins (?all=1: every session's, newest first); POST /api/pins pins a message; DELETE /api/pins?session=&id= unpins it.

import { isAuthed, requireWrite } from "./auth.ts";
import { MAX_PINS, parsePin, pins } from "./pins.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handlePins(req: Request, url: URL, token: string | null): Promise<Response | null> {
  if (url.pathname !== "/api/pins") return null;
  if (req.method === "GET") {
    if (!isAuthed(req, token)) return fail(401, "unauthorized");
    if (url.searchParams.get("all") === "1") return Response.json({ ok: true, pins: pins().listAll() });
    return Response.json({ ok: true, pins: pins().list(url.searchParams.get("session") ?? "") });
  }
  if (req.method !== "POST" && req.method !== "DELETE") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  if (req.method === "DELETE") {
    pins().remove(url.searchParams.get("session") ?? "", url.searchParams.get("id") ?? "");
    return Response.json({ ok: true });
  }
  const pin = parsePin(await req.json().catch(() => null));
  if (!pin) return fail(400, "Not a message that can be pinned.");
  return pins().add(pin) ? Response.json({ ok: true }) : fail(409, `At most ${MAX_PINS} messages can be pinned: unpin some first.`);
}
