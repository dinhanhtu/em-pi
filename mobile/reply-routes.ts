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

export type Replied = { ok: true } | { ok: false; status: number; error: string };

/** Types `text` into an agent pane as its next message, unless the pane is in a moment where it would go elsewhere (see above). */
export async function replyTo(paneId: string, text: string, approvalId?: unknown): Promise<Replied> {
  const r = await resolve(paneId);
  if ("ok" in r) return r;
  if (!r.agent) return { ok: false, status: 403, error: "This pane is not running an agent." };
  const approval = APPROVAL_AGENTS.has(r.agent) ? await approvalOf(await look(r, 60), () => look(r, DEEP_LINES)) : null;
  if (approval?.kind === "numbered" || approval?.kind === "buttons") return { ok: false, status: 409, error: "The agent is asking: answer it in the pane; typing there would not reach it." };
  if (approval && approval.id !== approvalId) return { ok: false, status: 409, error: "An approval is waiting that this reply was not written for; open the pane." };
  if (!approval && approvalId !== undefined) return { ok: false, status: 409, error: "That approval has already been answered." };
  const ask = approval || (r.agent !== "omp" && r.agent !== "claude" && r.agent !== "agy") ? null : await currentAsk(r);
  if (ask?.form.fields.length || ask?.form.deck) return { ok: false, status: 409, error: "A form is waiting: answer it with its card in the pane." };
  const sent = await sendText(paneId, text.replace(/\n+/g, " "));
  return "ok" in sent && !sent.ok ? sent : { ok: true };
}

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
  const done = await replyTo(paneId, text, body?.id);
  return done.ok ? Response.json({ ok: true }) : fail(done.status, done.error);
}
