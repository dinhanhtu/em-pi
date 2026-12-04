// GET  /api/panes/<id>/ask  -> {ask: {id, fields, supported} | null}: the open omp ask form, for answering by tapping.
// POST /api/panes/<id>/ask  {id, answers: number[][], others?: (string | null)[]}: one list of option numbers per question, and
// a typed "Other" answer for the questions that have one. Keys are sent
// blind, so first the log must still show that same ask open and its dialog must be on screen; with several
// questions the screen is checked again before the final Enter.

import { PANE_ID_RE } from "./agents.ts";
import { askPlan, otherRow } from "./ask-form.ts";
import { requireWrite } from "./auth.ts";
import { sessionForPane } from "./pane-session.ts";
import { openAsk, type AskInfo } from "./pending-ask.ts";
import { lastPromptCached, sessionFileCached } from "./prompts.ts";
import { look, press } from "./pane-press.ts";
import { resolve, type Resolved } from "./screen.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });
const alnum = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** The dialog box is up and shows this form's first question (so it is this form, not another one). */
export function dialogShowsForm(screen: string, ask: AskInfo): boolean {
  const want = alnum(ask.form.fields[0]?.question ?? "").slice(0, 24);
  return /[╭┌]─ Ask\b/.test(screen) && want.length > 0 && alnum(screen).includes(want);
}

/** After the picks, with several questions: every one is counted answered and the cursor rests on Submit. */
export function restsOnSubmit(screen: string, answered: number, of: number): boolean {
  return screen.includes(`${answered} of ${of} answered`) && /❯\s+Submit/.test(screen);
}

export async function currentAsk(r: Resolved): Promise<AskInfo | null> {
  if (!r.target) return null;
  lastPromptCached(r.pane, r.target); // keeps the cache fresh for the pane list
  const file = sessionFileCached(r.paneId) ?? (await sessionForPane(r.pane, r.target))?.file;
  return file ? openAsk(file) : null;
}

export async function handleAsk(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/ask$/);
  if (!m || (req.method !== "GET" && req.method !== "POST")) return null;
  const write = req.method === "POST";
  if (write) {
    const denied = requireWrite(req, token);
    if (denied) return denied;
  }
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const r = await resolve(paneId);
  if ("ok" in r) return fail(r.status, r.error);
  if (!r.agent) return fail(403, "This pane is not running an agent.");
  const ask = await currentAsk(r);
  if (!write) return Response.json({ ok: true, ask: ask && ask.form.fields.length ? { id: ask.id, supported: ask.form.supported, fields: ask.form.fields.map((f) => ({ ...f, other: otherRow(f) })) } : null });

  const body = (await req.json().catch(() => null)) as { id?: unknown; answers?: unknown; others?: unknown } | null;
  if (!ask || ask.id !== body?.id) return fail(409, "That question is no longer open.");
  const plan = askPlan(ask.form, body?.answers, body?.others);
  if (!plan) return fail(400, "Answers do not match the question.");
  if (!dialogShowsForm(await look(r, 80), ask)) return fail(409, "The question is not showing in the terminal; answer it there.");
  if (!(await press(r, plan.keys))) return fail(502, "Delivery to nvim terminal failed.");
  if (plan.answered !== null) {
    await Bun.sleep(400);
    if (!restsOnSubmit(await look(r, 80), plan.answered, ask.form.fields.length)) return fail(409, "The terminal did not take the answers as expected; check it and finish there.");
  }
  return (await press(r, plan.submit)) ? Response.json({ ok: true }) : fail(502, "Delivery to nvim terminal failed.");
}
