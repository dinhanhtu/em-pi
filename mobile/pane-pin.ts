// POST /api/panes/:id/pin-account {account}: types `/session pin <email>` into an idle omp pane, so the session spends
// on that Anthropic account (omp pins an account per session and refuses while it streams). Only an account the quota
// cache lists is accepted, so the phone cannot type anything else after the command.

import { PANE_ID_RE } from "./agents.ts";
import { isAuthed } from "./auth.ts";
import { notIdle } from "./idle-gate.ts";
import { pinChoices } from "./pane-account.ts";
import { freshQuota } from "./quota-refresh.ts";
import type { QuotaSnapshot } from "./quota.ts";
import { resolve, sendText, type Failure } from "./screen.ts";

export async function paneAccountPin(paneId: string, account: string, snap: QuotaSnapshot): Promise<{ ok: true } | Failure> {
  const choice = pinChoices(snap).find((c) => c.value === account);
  if (!choice) return { ok: false, error: "That account is not one omp is signed in with.", status: 400 };
  const r = await resolve(paneId);
  if ("ok" in r) return r;
  if (r.agent !== "omp") return { ok: false, error: "Only an omp pane can pin an account; Claude Code uses the one it is signed in with.", status: 403 };
  const busy = await notIdle(r);
  return busy ?? sendText(paneId, `/session pin ${choice.value}`);
}

export async function handlePaneAccountPin(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/pin-account$/);
  if (!m || req.method !== "POST") return null;
  if (!isAuthed(req, token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return Response.json({ ok: false, error: "Bad pane id." }, { status: 400 });
  let body: { account?: unknown };
  try {
    body = (await req.json()) as { account?: unknown };
  } catch {
    return Response.json({ ok: false, error: "Send {\"account\": \"…\"}." }, { status: 400 });
  }
  const done = await paneAccountPin(paneId, typeof body.account === "string" ? body.account.trim() : "", (await freshQuota()));
  return done.ok ? Response.json({ ok: true }) : Response.json({ ok: false, error: done.error }, { status: done.status });
}
