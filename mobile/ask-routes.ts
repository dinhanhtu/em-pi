// GET  /api/panes/<id>/ask  -> {ask: {id, fields, supported, deck?, deckState?} | null}: the open omp ask form / booldeck or Claude choice menu.
// POST /api/panes/<id>/ask  {id, answers, others?} or {id, deck: {index, action, note?}}: answers it by pressing keys in the pane.
// Keys are sent blind, so first the log/screen must still show that same ask open and on screen; with several
// questions the screen is checked again before the final Enter.

import { PANE_ID_RE } from "./agents.ts";
import { askPlan, deckPlan, deckScreenState, otherRow, type DeckAction } from "./ask-form.ts";
import { isAuthed, requireWrite } from "./auth.ts";
import { agyAskPlan, parseAgyAsk, type AgyAsk } from "./agy-ask.ts";
import { claudeAskPlan, parseClaudeAsk, type ClaudeAsk } from "./claude-ask.ts";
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

export type ActiveAsk = AskInfo & { claude?: ClaudeAsk; agy?: AgyAsk };

export async function currentAsk(r: Resolved): Promise<ActiveAsk | null> {
  if (r.agent === "agy") {
    const parsed = parseAgyAsk(await look(r, 80));
    return parsed ? { id: parsed.id, form: parsed.form, agy: parsed } : null;
  }
  if (r.agent === "claude") {
    const parsed = parseClaudeAsk(await look(r, 80));
    return parsed ? { id: parsed.id, form: parsed.form, claude: parsed } : null;
  }
  if (!r.target) return null;
  lastPromptCached(r.pane, r.target); // keeps the cache fresh for the pane list
  const file = sessionFileCached(r.paneId) ?? (await sessionForPane(r.pane, r.target))?.file;
  return file ? openAsk(file) : null;
}

function formatAskPayload(ask: ActiveAsk, screen?: string) {
  if (ask.form.deck) {
    const deckState = screen !== undefined ? deckScreenState(screen, ask.form.deck.cards.length) : null;
    return { id: ask.id, supported: ask.form.supported, fields: [], deck: ask.form.deck, deckState };
  }
  if (!ask.form.fields.length) return null;
  const claude = ask.claude;
  const agy = ask.agy;
  return {
    id: ask.id,
    supported: ask.form.supported,
    fields: ask.form.fields.map((f) => ({ ...f, other: claude ? claude.otherRow !== null : agy ? agy.otherRow !== null : otherRow(f) })),
  };
}

const REDRAW_MS = 2400;

const DECK_ACTIONS = new Set<DeckAction>(["yes", "no", "skip", "back", "submit"]);

export async function handleAsk(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const m = url.pathname.match(/^\/api\/panes\/([^/]+)\/ask$/);
  if (!m || (req.method !== "GET" && req.method !== "POST")) return null;
  const write = req.method === "POST";
  const denied = write ? requireWrite(req, token) : isAuthed(req, token) ? null : fail(401, "unauthorized");
  if (denied) return denied;
  const paneId = decodeURIComponent(m[1]!);
  if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
  const r = await resolve(paneId);
  if ("ok" in r) return fail(r.status, r.error);
  if (!r.agent) return fail(403, "This pane is not running an agent.");
  if (r.agent !== "omp" && r.agent !== "claude" && r.agent !== "agy") return write ? fail(403, "Only omp, Claude Code and agy panes have ask dialogs here.") : Response.json({ ok: true, ask: null });

  const ask = await currentAsk(r);
  if (!write) {
    if (!ask) return Response.json({ ok: true, ask: null });
    const screen = ask.form.deck ? await look(r, 80) : undefined;
    return Response.json({ ok: true, ask: formatAskPayload(ask, screen) });
  }

  const body = (await req.json().catch(() => null)) as { id?: unknown; answers?: unknown; others?: unknown; deck?: { index?: unknown; action?: unknown; note?: unknown } } | null;
  if (!ask || ask.id !== body?.id) return fail(410, "That question is no longer open.");

  if (ask.form.deck) {
    const d = body?.deck;
    if (!d || typeof d !== "object" || typeof d.index !== "number" || !Number.isInteger(d.index) || typeof d.action !== "string" || !DECK_ACTIONS.has(d.action as DeckAction)) {
      return fail(400, "Deck action is invalid.");
    }
    const screen = await look(r, 80);
    const state = deckScreenState(screen, ask.form.deck.cards.length);
    if (!state || state.index !== d.index) return fail(409, "The card moved in the terminal; check the current card.");
    const steps = deckPlan(ask.form.deck, state, d.action as DeckAction, d.note);
    if (!steps) return fail(400, "Action does not fit this card.");
    if (!(await press(r, steps))) return fail(502, "Delivery to nvim terminal failed.");
    if (d.action === "submit") return Response.json({ ok: true, done: true });
    await Bun.sleep(150);
    const nextScreen = await look(r, 80);
    return Response.json({ ok: true, done: false, ask: formatAskPayload(ask, nextScreen) });
  }

  if (ask.agy) {
    const steps = agyAskPlan(ask.agy, body?.answers, body?.others);
    if (!steps) return fail(400, "Answers do not match the question.");
    if (!(await press(r, steps))) return fail(502, "Delivery to nvim terminal failed.");
    await Bun.sleep(250);
    const next = parseAgyAsk(await look(r, 80));
    if (next && next.id !== ask.id) return Response.json({ ok: true, done: false, ask: formatAskPayload({ id: next.id, form: next.form, agy: next }) });
    return Response.json({ ok: true, done: true });
  }

  if (ask.claude) {
    const steps = claudeAskPlan(ask.claude, body?.answers, body?.others);
    if (!steps) return fail(400, "Answers do not match the question.");
    if (!(await press(r, steps))) return fail(502, "Delivery to nvim terminal failed.");
    await Bun.sleep(250);
    const next = parseClaudeAsk(await look(r, 80));
    if (next && next.id !== ask.id) return Response.json({ ok: true, done: false, ask: formatAskPayload({ id: next.id, form: next.form, claude: next }) });
    return Response.json({ ok: true, done: true });
  }

  const plan = askPlan(ask.form, body?.answers, body?.others);
  if (!plan) return fail(400, "Answers do not match the question.");
  if (!dialogShowsForm(await look(r, 80), ask)) return fail(409, "The question is not showing in the terminal; answer it there.");
  if (!(await press(r, plan.keys))) return fail(502, "Delivery to nvim terminal failed.");
  if (plan.answered !== null) {
    // A busy agent redraws slowly, so look again for a while before giving up; the Enter is only sent once the screen shows every answer taken.
    let rested = false;
    for (let waited = 0; !rested && waited <= REDRAW_MS; waited += 300) {
      await Bun.sleep(waited === 0 ? 400 : 300);
      rested = restsOnSubmit(await look(r, 80), plan.answered, ask.form.fields.length);
    }
    if (!rested) return fail(409, "The terminal did not take the answers as expected; check it and finish there.");
  }
  return (await press(r, plan.submit)) ? Response.json({ ok: true, done: true }) : fail(502, "Delivery to nvim terminal failed.");
}
