// POST /api/panes/<id>/reply {text, id?}: a typed answer from a notification's reply box. It is a message to the agent, with
// two guards for the moments a message would go somewhere else: on an "Allow tool" dialog, typing denies the call and sends
// the text as steering, so the notification's dialog id must still match; an open ask form takes its answers from the
// form's own card. Otherwise it is sent as the next message, like the message box.

import { MAX_LINE_CHARS, PANE_ID_RE } from "./agents.ts";
import { APPROVAL_AGENTS } from "./approval.ts";
import { approvalOf, DEEP_LINES } from "./approval-deep.ts";
import { currentAsk } from "./ask-routes.ts";
import { requireWrite } from "./auth.ts";
import { look } from "./pane-press.ts";
import { resolve, sendText } from "./screen.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });

export async function handleReply(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/reply$/);
  if (!m || req.method !== "POST") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const body = (await req.json().catch(() => null)) as { text?: unknown; id?: unknown } | null;
  const text = typeof body?.text === "string" ? body.text.replace(/\r\n?/g, "\n").trim() : "";
  if (!text || text.length > MAX_LINE_CHARS) return fail(400, `Text must be 1-${MAX_LINE_CHARS} characters.`);
  const r = await resolve(paneId);
  if ("ok" in r) return fail(r.status, r.error);
  if (!r.agent) return fail(403, "This pane is not running an agent.");

  const approval = APPROVAL_AGENTS.has(r.agent) ? await approvalOf(await look(r, 60), () => look(r, DEEP_LINES)) : null;
  if (approval?.kind === "numbered" || approval?.kind === "buttons") return fail(409, "The agent is asking: answer it in the pane; typing there would not reach it.");
  if (approval && approval.id !== body?.id) return fail(409, "An approval is waiting that this reply was not written for; open the pane.");
  if (!approval && body?.id !== undefined) return fail(409, "That approval has already been answered.");
  const ask = approval || r.agent !== "omp" ? null : await currentAsk(r);
  if (ask?.form.fields.length) return fail(409, "A form is waiting: answer it with its card in the pane.");
  const sent = await sendText(paneId, text.replace(/\n+/g, " "));
  return "ok" in sent && !sent.ok ? fail(sent.status, sent.error) : Response.json({ ok: true });
}
