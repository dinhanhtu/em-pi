// POST /api/panes/<id>/answer {answer: "yes" | "no"}: answers a y/n question from a notification button. Unlike a bare
// key press it first looks at the pane, so a tap on an old notification cannot send y to whatever is on screen now.

import { PANE_ID_RE } from "./agents.ts";
import { requireWrite } from "./auth.ts";
import { stripComposer } from "./composer.ts";
import { captureTarget } from "./detect.ts";
import { resolve, sendNamedKey } from "./screen.ts";
import { wantsYesNo } from "./status.ts";
import { capturePane } from "./panes.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleAnswer(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/answer$/);
  if (!m || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const answer = ((await req.json().catch(() => null)) as { answer?: unknown } | null)?.answer;
  if (answer !== "yes" && answer !== "no") return fail(400, "answer must be yes or no.");
  const r = await resolve(paneId);
  if ("ok" in r) return fail(r.status, r.error);
  if (!r.agent) return fail(403, "This pane is not running an agent.");
  const screen = stripComposer(r.target ? await captureTarget(r.target, 20) : await capturePane(paneId, 20));
  if (!wantsYesNo(screen)) return fail(409, "That question is no longer on screen.");
  const sent = await sendNamedKey(paneId, answer === "yes" ? "y" : "n");
  return "ok" in sent && !sent.ok ? fail(sent.status, sent.error) : Response.json({ ok: true });
}
