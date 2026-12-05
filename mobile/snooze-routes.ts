// GET /api/snooze -> {until}: when the snooze ends (ms), or null.
// POST /api/snooze {minutes: 0 | 60 | 240}: holds back every notification for that long (0 ends it). See snooze.ts.

import { isAuthed, requireWrite } from "./auth.ts";
import { SNOOZE_MINUTES, snooze, type SnoozeStore } from "./snooze.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleSnooze(req: Request, url: URL, token: string | null, store: SnoozeStore = snooze()): Promise<Response | null> {
  if (url.pathname !== "/api/snooze") return null;
  if (req.method === "GET") return isAuthed(req, token) ? Response.json({ ok: true, until: store.until() }) : fail(401, "unauthorized");
  if (req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const minutes = ((await req.json().catch(() => null)) as { minutes?: unknown } | null)?.minutes;
  if (typeof minutes !== "number" || (minutes !== 0 && !(SNOOZE_MINUTES as readonly number[]).includes(minutes))) return fail(400, `Minutes is 0 or one of ${SNOOZE_MINUTES.join(", ")}.`);
  store.set(minutes);
  return Response.json({ ok: true, until: store.until() });
}
