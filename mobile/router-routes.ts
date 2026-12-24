// POST /api/router {text} -> {state: "proposed"|"none"|"off", ...}: ask the trained router where a
// paneless message belongs. It answers; it never acts (contract EPI-ROUTE-CT-001, ADR-002).
// POST /api/router/confirm {id, action} closes the collection row for a proposal.
// GET  /api/router/status -> cached health probe; row count only, never row contents.

import { isAuthed, requireWrite } from "./auth.ts";
import { routeOnce, routerStatus, type RouterDeps } from "./router.ts";
import { liveCollect } from "./router-collect.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });
const MESSAGE_CHARS = 600; // the harness budget: a longer message is a paste and must not push the pane list out
const ID_RE = /^[\da-f]{16}$/;

export async function handleRouter(req: Request, url: URL, token: string | null, deps: RouterDeps = {}): Promise<Response | null> {
  const port = Number(url.port) || 4790;
  if (url.pathname === "/api/router/status") {
    if (req.method !== "GET") return null; // a wrong method falls through like every route: the chain's auth gate, not this handler, decides what an unauthenticated stranger learns
    if (!isAuthed(req, token)) return fail(401, "unauthorized");
    return Response.json({ ok: true, ...(await routerStatus({ ...deps, port })) });
  }
  if (url.pathname === "/api/router/confirm") {
    if (req.method !== "POST") return null;
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const b = (await req.json().catch(() => null)) as { id?: unknown; action?: unknown; edited?: unknown } | null;
    if (typeof b?.id !== "string" || !ID_RE.test(b.id)) return fail(400, "Bad proposal id.");
    if (b.action !== null && (typeof b.action !== "object" || Array.isArray(b.action))) return fail(400, "The action must be a decision object.");
    if (b.action !== null && JSON.stringify(b.action).length > 2000) return fail(400, "The action is too large.");
    // a cancel closes the row with accepted null and edited false; a carried decision defaults to "differs"
    const edited = typeof b.edited === "boolean" ? b.edited : undefined;
    return liveCollect().finish(b.id, (b.action ?? null) as Record<string, unknown> | null, edited) ? Response.json({ ok: true }) : fail(404, "No such proposal: it may have expired.");
  }
  if (url.pathname !== "/api/router" || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const b = (await req.json().catch(() => null)) as { text?: unknown } | null;
  const text = typeof b?.text === "string" ? b.text.trim().slice(0, MESSAGE_CHARS) : "";
  if (!text) return fail(400, "Say what the message is, up to 600 characters.");
  const r = await routeOnce(text, { ...deps, port });
  return Response.json({
    ok: true,
    state: r.state,
    reason: r.reason,
    tookMs: r.tookMs,
    decision: r.decision,
    label: r.label,
    id: r.id,
    execPane: r.execPane,
    danger: r.danger,
  });
}
