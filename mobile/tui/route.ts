// The paneless steward box the phone's Route chip drives (POST /api/router, /api/router/confirm):
// type a message, the steward names the pane, agent or doc that should take it, Enter carries it out
// through the routes this client already has, `x` declines. Every answer is collected by the server
// to model/data/live.jsonl, so the next fine-tune learns from these choices.

import { confirmBody, displayArgs, execRequest, healthLine, reasonLine, refusalFor, type Proposal, type RouterStatus } from "../web/src/routerLogic.ts";
import type { Api } from "./api.ts";
import { clip, wrap } from "./term.ts";
import { t } from "./theme.ts";

/** The proposal and the exact message it answered: Confirm sends the body the decision trimmed. */
export interface RouteCard {
  p: Proposal;
  text: string;
}

export interface RouteState {
  /** The message being typed; null once a proposal is on screen. */
  typed: string | null;
  /** The answer to the message sent, kept until it is confirmed, declined or replaced. */
  card: RouteCard | null;
  /** Why Confirm refused; the card stays, so the message can still be declined or sent by hand. */
  outcome: string | null;
  busy: boolean;
  /** The router's health line, read when the box opens; null until it arrives. */
  health: string | null;
}

export const startRoute = (): RouteState => ({ typed: "", card: null, outcome: null, busy: false, health: null });

/** An unanswered probe reads as down, as on the phone, so a dead router is told before a message is typed for it. */
export const routeHealth = (api: Api): Promise<string> =>
  api.get<RouterStatus>("/api/router/status").then(healthLine, () => healthLine({ up: false, lastError: "unreachable", p50Ms: null, lastAt: 0, rows: 0 }));

export type RouteStep = "ask" | "confirm" | "decline" | "back" | null;

/** One key: the box types and Enter sends; on a proposal Enter confirms and x (or Esc) declines. */
export function routeKey(s: RouteState, k: string): RouteStep {
  if (s.typed !== null) {
    if (k === "esc") return s.typed.trim() === "" ? "back" : ((s.typed = ""), null);
    if (k === "enter") return s.typed.trim() && !s.busy ? "ask" : null;
    if (k === "backspace") s.typed = [...s.typed].slice(0, -1).join("");
    else if ([...k].length === 1 && k >= " ") s.typed += k;
    return null;
  }
  const p = s.card?.p;
  if (!p) return k === "esc" || k === "q" ? "back" : null;
  if (p.state !== "proposed") return k === "enter" || k === "esc" || k === "q" ? "back" : null;
  if (k === "enter") return s.busy ? null : "confirm";
  if (k === "x" || k === "esc") return "decline";
  return null;
}

export const routeAsk = async (api: Api, text: string): Promise<RouteCard> => ({ p: await api.post<Proposal>("/api/router", { text }), text });

/** Declining closes the row with the answer the harness would want: the proposal was refused. */
export const routeDecline = (api: Api, card: RouteCard): Promise<unknown> => api.post("/api/router/confirm", confirmBody(card.p.id, null, false));

export interface RouteOutcome {
  note: string;
  /** For a shown doc: the pane whose git route read it, which is the screen to land on. */
  openPane?: string;
}

/** Enter: close the row, then carry the proposal out through routes that already exist. */
export async function routeConfirm(api: Api, card: RouteCard): Promise<RouteOutcome> {
  const live = await api.get<{ paneId: string }[]>("/api/panes").catch(() => []);
  const refusal = refusalFor(card.p, (live ?? []).map((x) => x.paneId));
  if (refusal) return { note: refusal };
  const exec = execRequest(card.p, card.text);
  if (!exec) return { note: reasonLine(card.p) };
  await api.post("/api/router/confirm", confirmBody(card.p.id, card.p.decision, false));
  if (exec.kind === "doc") {
    await api.get(exec.url);
    return { note: `Opened ${exec.doc}.`, openPane: exec.pane };
  }
  if (exec.method === "GET") await api.get(exec.url);
  else await api.post(exec.url, exec.body);
  return { note: exec.kind === "send" ? "Sent to the pane." : exec.kind === "open" ? "Opening the project…" : "Called." };
}

/** The rows under the head: what Route is while typing, then the card the way the phone paints it. */
export function routeLines(s: RouteState, w: number): string[] {
  if (s.typed !== null) return [t.muted("The steward names the pane, agent or doc this message should reach."), ...(s.health ? [t.muted(clip(s.health, w))] : [])];
  const p = s.card?.p;
  if (!p) return [];
  if (p.state !== "proposed") return [t.red(reasonLine(p))];
  const out: string[] = [`${t.cyan("▸")} ${t.bold(clip(p.label ?? "", Math.max(8, w - 3)))}`];
  for (const a of p.danger === "confirm" ? displayArgs(p) : []) out.push(`  ${t.muted(clip(a, Math.max(8, w - 2)))}`);
  if (p.decision?.do === "forward") {
    const body = String(execRequest(p, s.card!.text)?.body?.text ?? s.card!.text);
    for (const l of wrap(body, Math.max(8, w - 4))) out.push(`  ${t.soft(l)}`);
  }
  if (s.outcome !== null) out.push(`  ${t.red(s.outcome)}`);
  return out;
}

export const routeHint = (s: RouteState): string =>
  s.typed !== null
    ? "Enter route it · Esc back"
    : s.card?.p.state === "proposed"
      ? "Enter confirm · x decline"
      : "Esc back";
