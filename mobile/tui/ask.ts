// An omp question form (several choices, an optional typed "Other") answered from the text client as the phone's
// ask panel does (GET/POST /api/panes/:id/ask). Digits pick, Enter moves on and finally sends; the server presses the keys in the pane
// and refuses an answer whose form is no longer open, so a stale answer cannot land on a different question.

import type { AskField, AskInfo } from "../web/src/types.ts";
import type { Api } from "./api.ts";
import { PALETTE, roundBox, t } from "./theme.ts";

/** The form being answered, and the one just sent: the agent redraws for a moment, so that same form stays hidden meanwhile. */
export type PaneAsk = { info: AskInfo | null; q: number; picks: number[][]; typed: string[]; typing: string | null; answered?: { id: string; until: number } };

const GRACE_MS = 4000;
const path = (paneId: string) => `/api/panes/${encodeURIComponent(paneId)}/ask`;
const empty = (answered?: PaneAsk["answered"]): PaneAsk => ({ info: null, q: 0, picks: [], typed: [], typing: null, answered });

/** What the form already has ticked: the last radio, every checkbox. */
const ticked = (f: AskField): number[] => {
  const on = f.options.flatMap((o, i) => (o.checked && !o.disabled ? [i] : []));
  return f.multi ? on : on.slice(-1);
};

/**
 * The open form, kept in place while it is the same one so picks made during the read are not lost. Only forms a key press can fill in
 * show: a pane without an agent that asks, a failed read (the previous state stays) or a form answered a moment ago show nothing.
 */
export async function readAsk(api: Api, paneId: string, agent: string | null, prev?: PaneAsk, now = Date.now()): Promise<PaneAsk> {
  if (agent !== "omp" && agent !== "claude" && agent !== "agy") return empty();
  const r = await api.get<{ ask: AskInfo | null }>(path(paneId)).catch(() => null);
  if (!r) return prev ?? empty();
  const answered = prev?.answered && prev.answered.until > now ? prev.answered : undefined;
  const info = r.ask;
  // A text box is typed in the terminal itself; this strip only ticks options.
  if (!info || !info.supported || info.fields.length === 0 || info.fields.some((f) => f.text) || info.id === answered?.id) return empty(answered);
  if (prev?.info?.id === info.id) return Object.assign(prev, { info, answered });
  return { info, q: 0, picks: info.fields.map(ticked), typed: info.fields.map(() => ""), typing: null, answered };
}

/** A typed answer stands in for the pick of a single-choice question, and comes on top of the ticks of a multi-choice one. */
const ready = (a: PaneAsk, qi: number): boolean => (a.picks[qi]?.length ?? 0) > 0 || (a.typed[qi] ?? "").trim() !== "";
const allReady = (a: PaneAsk): boolean => a.info!.fields.every((_, qi) => ready(a, qi));

/** Why an Enter now would do nothing, or null: the usage log caught Enter rage-pressed on a form whose answer was blank, with no word on why. */
export function askBlocked(a: PaneAsk): string | null {
  const info = a.info;
  if (!info || a.typing !== null) return null;
  const f = info.fields[a.q]!;
  if (!ready(a, a.q)) return `Choose an answer first: press its number${f.other ? ", or o to type one" : ""}.`;
  if (a.q === info.fields.length - 1 && !allReady(a)) return "An earlier question has no answer yet: Backspace goes back to it.";
  return null;
}

/** "send" when the last Enter completes the form; "handled" when the key was the form's; null when it is the pane's own key. */
export function askKey(a: PaneAsk, k: string): "send" | "handled" | null {
  const info = a.info;
  if (!info) return null;
  const f = info.fields[a.q]!;
  if (a.typing !== null) {
    if (k === "esc") a.typing = null;
    else if (k === "enter") {
      a.typed[a.q] = a.typing;
      if (!f.multi && a.typing.trim()) a.picks[a.q] = [];
      a.typing = null;
    } else if (k === "backspace") a.typing = [...a.typing].slice(0, -1).join("");
    else if ([...k].length === 1) a.typing += k;
    return "handled";
  }
  const i = /^[1-9]$/.test(k) ? Number(k) - 1 : -1;
  if (i >= 0) {
    const o = f.options[i];
    if (!o || o.disabled) return null;
    const had = a.picks[a.q]!;
    if (!f.multi) (a.picks[a.q] = [i]), (a.typed[a.q] = "");
    else a.picks[a.q] = (had.includes(i) ? had.filter((n) => n !== i) : [...had, i]).sort((x, y) => x - y);
    return "handled";
  }
  if (k === "o" && f.other) return (a.typing = a.typed[a.q] ?? ""), "handled";
  if (k === "backspace" && a.q > 0) return a.q--, "handled";
  if (k !== "enter") return null;
  if (!ready(a, a.q)) return "handled";
  if (a.q < info.fields.length - 1) return a.q++, "handled";
  return allReady(a) ? "send" : "handled";
}

/** Sends the answers. The form's id goes with them so an answer to a form that changed meanwhile is refused. */
export async function sendAsk(api: Api, paneId: string, a: PaneAsk, now = Date.now()): Promise<PaneAsk> {
  const id = a.info!.id;
  await api.post(path(paneId), { id, answers: a.picks, others: a.typed.map((t) => t.trim() || null) });
  return empty({ id, until: now + GRACE_MS });
}

/** The current question with its numbered choices, then what is being typed for "Other". */
export function askLines(a: PaneAsk, w: number): string[] {
  const info = a.info;
  if (!info) return [];
  const f = info.fields[a.q]!;
  const more = info.fields.length > 1 ? t.muted(` (${a.q + 1}/${info.fields.length})`) : "";
  const rows = f.options.slice(0, 9).map((o, i) => {
    const on = a.picks[a.q]!.includes(i);
    const rawMark = f.multi ? (on ? "[x]" : "[ ]") : on ? "(•)" : "( )";
    const mark = on ? t.green(rawMark) : t.muted(rawMark);
    return `${t.cyan(String(i + 1))} ${mark} ${o.disabled ? t.muted(o.label) : t.fg(o.label)}`;
  });
  const typed = a.typed[a.q] ?? "";
  if (f.other) rows.push(`${t.cyan("o")} ${typed && a.typing === null ? t.soft(`Other: ${typed}`) : t.muted("Other…")}`);
  const inner = [`${t.yellow(f.question)}${more}`, ...rows];
  if (a.typing !== null) inner.push(`${t.cyan("Other ›")} ${t.fg(a.typing)}${t.cyan("▌")}`);
  return roundBox(inner, w, "Question", PALETTE.borderAccent, PALETTE.darkTitanium);
}

export function askHint(a: PaneAsk): string {
  if (!a.info) return "";
  if (a.typing !== null) return "type your answer · Enter keep · Esc cancel · ";
  const last = a.q === a.info.fields.length - 1;
  return `1-9 choose · Enter ${last ? "send" : "next"}${a.info.fields[a.q]!.other ? " · o other" : ""}${a.q > 0 ? " · ⌫ previous" : ""} · `;
}
