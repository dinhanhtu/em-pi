// GET /api/queued?pane=%3: the messages waiting to be sent (all of them, or one pane's).
// POST /api/panes/<id>/queue {text, at?}: queues a message for the agent in that pane. It is typed in when `at` (ms) has come
// and the agent is idle, or as soon as it is idle without `at`. POST /api/queued/<id>/cancel: takes one back out.

import { randomUUID } from "node:crypto";
import { MAX_LINE_CHARS, PANE_ID_RE } from "./agents.ts";
import { isAuthed, requireWrite } from "./auth.ts";
import { paneKey } from "./pane-pins.ts";
import { MAX_AHEAD_MS, MAX_QUEUED, queue, type QueueStore } from "./queued.ts";
import { resolve } from "./screen.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });
const shown = (q: { id: string; paneId: string; text: string; notBefore: number; createdAt: number }) => ({ id: q.id, paneId: q.paneId, text: q.text, notBefore: q.notBefore, createdAt: q.createdAt });

export async function handleQueued(req: Request, url: URL, token: string | null, store: QueueStore = queue(), now = Date.now()): Promise<Response | null> {
  if (url.pathname === "/api/queued" && req.method === "GET") {
    if (!isAuthed(req, token)) return fail(401, "unauthorized");
    const pane = url.searchParams.get("pane");
    return Response.json({ ok: true, items: store.list().filter((q) => !pane || q.paneId === pane).map(shown) });
  }
  const cancel = url.pathname.match(/^\/api\/queued\/([\w-]+)\/cancel$/);
  if (cancel && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    return store.remove(cancel[1]!) ? Response.json({ ok: true }) : fail(404, "Already sent or cancelled.");
  }
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/queue$/);
  if (!m || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const body = (await req.json().catch(() => null)) as { text?: unknown; at?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.replace(/\n+/g, " ").trim() : "";
  if (!text || text.length > MAX_LINE_CHARS) return fail(400, `Text must be 1-${MAX_LINE_CHARS} characters.`);
  const at = body?.at;
  if (at !== undefined && at !== null && (typeof at !== "number" || !Number.isFinite(at) || at > now + MAX_AHEAD_MS)) return fail(400, "That time is more than 8 days away, or not a time.");
  const r = await resolve(paneId);
  if ("ok" in r) return fail(r.status, r.error);
  if (!r.agent) return fail(403, "This pane is not running an agent.");
  const row = { id: randomUUID().slice(0, 8), paneId, key: paneKey(r.pane), cwd: r.pane.cwd, agent: r.agent, text, notBefore: Math.max(typeof at === "number" ? at : now, now), createdAt: now };
  return store.add(row) ? Response.json({ ok: true, item: shown(row) }) : fail(409, `At most ${MAX_QUEUED} messages can wait: cancel some first.`);
}
