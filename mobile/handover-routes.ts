// POST /api/sessions/:id/handover {to: "omp" | "agy"}: continue the session in the other agent, in a new tmux window -> {paneId, agent, from}. Needs the write token.

import { requireWrite } from "./auth.ts";
import { handOver, isHandoverTo } from "./handover.ts";
import { pickSession } from "./projects.ts";

export async function handleHandover(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/sessions\/([^/]+)\/handover$/);
  if (!m || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const to = ((await req.json().catch(() => null)) as { to?: unknown } | null)?.to;
  if (!isHandoverTo(to)) return Response.json({ ok: false, error: "to is omp or agy." }, { status: 400 });
  const r = await handOver(decodeURIComponent(m[1]!), to, await pickSession());
  if (!r.ok) return Response.json({ ok: false, error: r.error }, { status: r.status });
  const { ok, file: _file, ...rest } = r;
  return Response.json({ ok, ...rest });
}
