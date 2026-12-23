// GET /api/panes/:id/account: the agent in the pane, the account it is using and what is left on it ({agent, provider, account, windows, fetchedAt, note?, context?: {tokens, window, model}, canDetect?, detectedAt?}).
// `context` is how full the agent's context is (omp and Claude Code panes with a session); `window` is null where the model's is unknown.
// `canDetect`: an omp that has not published its account, which POST /api/panes/:id/detect-account can ask (it types `/session pin active` into the pane); `detectedAt` when its answer is the account shown (kept per session, so asking again is only to refresh it).

import { PANE_ID_RE } from "./agents.ts";
import { isAuthed } from "./auth.ts";
import { detectAccount, detectKey, detectedFor, stillAnswers } from "./detect-account.ts";
import { accountFor, pinChoices, readActive } from "./pane-account.ts";
import { freshQuota } from "./quota-refresh.ts";
import { lastModelProvider } from "./omp-model.ts";
import { paneCompactions } from "./pane-compactions.ts";
import { paneContext } from "./pane-context.ts";
import { sessionForPane } from "./pane-session.ts";
import { resolve } from "./screen.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleAccount(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/(account|detect-account)$/);
  if (!m || req.method !== (m[2] === "account" ? "GET" : "POST")) return null;
  if (!isAuthed(req, token)) return fail(401, "unauthorized");
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  if (m[2] === "detect-account") {
    const d = await detectAccount(paneId);
    return d.ok ? Response.json(d) : fail(d.status, d.error);
  }
  const r = await resolve(paneId);
  if ("ok" in r) return fail(r.status, r.error);
  if (!r.agent) return fail(403, "This pane is not running an agent.");
  const active = r.agent === "omp" ? readActive(paneId) : null;
  const sessionFile = r.agent === "omp" && r.target ? (await sessionForPane(r.pane, r.target))?.file : undefined;
  const file = active ? undefined : sessionFile;
  const compactions = sessionFile ? await paneCompactions(sessionFile) : null;
  const modelProvider = file ? lastModelProvider(file) : null;
  const saved = r.agent === "omp" && !active ? detectedFor(detectKey(paneId, file)) : null;
  // An answer given before a switch of provider is a different account's: it is not shown, and asking again replaces it.
  const detected = saved && stillAnswers(saved, modelProvider) ? saved : null;
  const context = await paneContext(r.pane, r.target, r.agent);
  const snap = await freshQuota();
  const account = accountFor(r.agent, active, snap, modelProvider, detected);
  const pins = r.agent === "omp" ? pinChoices(snap) : [];
  return Response.json({ ok: true, ...account, ...(pins.length ? { pinChoices: pins } : {}), ...(context ? { context } : {}), ...(compactions ? { compactions } : {}), ...(detected ? { detectedAt: detected.at } : {}), ...(r.agent === "omp" && r.target && !active ? { canDetect: true } : {}) });
}
