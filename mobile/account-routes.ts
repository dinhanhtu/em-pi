// GET /api/panes/:id/account: the agent in the pane, the account it is using and what is left on it ({agent, provider, account, windows, fetchedAt, note?, context?: {tokens, window, model}}).
// `context` is how full the agent's context is (omp and Claude Code panes with a session); `window` is null where the model's is unknown.

import { PANE_ID_RE } from "./agents.ts";
import { isAuthed } from "./auth.ts";
import { accountFor, readActive } from "./pane-account.ts";
import { freshQuota } from "./quota-refresh.ts";
import { lastModelProvider } from "./omp-model.ts";
import { paneContext } from "./pane-context.ts";
import { sessionForPane } from "./pane-session.ts";
import { resolve } from "./screen.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleAccount(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/account$/);
  if (!m || req.method !== "GET") return null;
  if (!isAuthed(req, token)) return fail(401, "unauthorized");
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const r = await resolve(paneId);
  if ("ok" in r) return fail(r.status, r.error);
  if (!r.agent) return fail(403, "This pane is not running an agent.");
  const active = r.agent === "omp" ? readActive(paneId) : null;
  const file = r.agent === "omp" && !active && r.target ? (await sessionForPane(r.pane, r.target))?.file : undefined;
  const context = await paneContext(r.pane, r.target, r.agent);
  return Response.json({ ok: true, ...accountFor(r.agent, active, await freshQuota(), file ? lastModelProvider(file) : null), ...(context ? { context } : {}) });
}
