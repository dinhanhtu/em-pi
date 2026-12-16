// POST /api/usage {events: [{t, k, l, ms?}]}: the dashboard reports what it was used for; see usage.ts. -> {ok, saved}
// GET /api/usage?days=7 -> {ok, enabled, summary}: the busiest screens and buttons, the ones that seem broken, and the errors.

import { apifailForward } from "./apifail-forward.ts";
import { isAuthed, requireWrite } from "./auth.ts";
import { cleanEvents, usage, type UsageLog } from "./usage.ts";

const MAX_BODY = 32_000;

export async function handleUsage(req: Request, url: URL, token: string | null, log: UsageLog = usage()): Promise<Response | null> {
  if (url.pathname !== "/api/usage") return null;
  if (req.method === "GET") {
    if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
    const days = Math.min(90, Math.max(1, Math.floor(Number(url.searchParams.get("days"))) || 7));
    return Response.json({ ok: true, enabled: log.enabled, summary: log.summary(days) });
  }
  if (req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const text = await req.text();
  if (text.length > MAX_BODY) return Response.json({ ok: false, error: "Too much at once." }, { status: 413 });
  let body: { events?: unknown } | null = null;
  try {
    body = JSON.parse(text) as { events?: unknown };
  } catch {
    // answered below
  }
  if (!body || !Array.isArray(body.events)) return Response.json({ ok: false, error: "Send {events: [...]}." }, { status: 400 });
  const events = cleanEvents(body.events, Date.now());
  // A failed request is passed on to the em-pi agent pane; a forward problem never fails the usage post.
  void apifailForward().note(events).catch(() => {});
  return Response.json({ ok: true, saved: log.append(events) });
}
