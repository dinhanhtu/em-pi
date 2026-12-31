// POST /api/wording {text, tone?} -> {text}: the message box's draft, reworded. A helper that is down answers 502 with
// the reason, and the phone keeps the draft as it was.
// POST /api/wording/check {text} -> {issues: [{original, suggestion, reason, severity}]}: what is wrong with the draft.

import { requireWrite } from "./auth.ts";
import { checkDraft, rewriteDraft, type Run } from "./wording.ts";
import { DEFAULT_TONE } from "./web/src/wordingTones.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleWording(req: Request, url: URL, token: string | null, run?: Run): Promise<Response | null> {
  const check = url.pathname === "/api/wording/check";
  if ((url.pathname !== "/api/wording" && !check) || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const b = (await req.json().catch(() => null)) as { text?: unknown; tone?: unknown; language?: unknown } | null;
  if (check) {
    if (typeof b?.text !== "string") return fail(400, "Give the message to check.");
    const c = await checkDraft(b.text, run);
    return c.issues ? Response.json({ ok: true, issues: c.issues }) : fail(c.status, c.error ?? "wording check failed");
  }
  if (typeof b?.text !== "string") return fail(400, "Give the message to reword.");
  const r = await rewriteDraft(b.text, typeof b.tone === "string" ? b.tone : DEFAULT_TONE, run, typeof b.language === "string" ? b.language : undefined);
  return r.text !== undefined ? Response.json({ ok: true, text: r.text }) : fail(r.status, r.error ?? "wording failed");
}
