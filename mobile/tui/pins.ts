// The phone's Pinned list in the text client: every message pinned across sessions, newest pin first, and Enter reads its
// session from that message on. Filtering uses the phone's words (project, session title, who said it, the snippet);
// pinning and unpinning stay on the phone, which is where a message is picked.

import { filterPins, pinWho } from "../web/src/logic.ts";
import type { Pin } from "../web/src/types.ts";
import { PALETTE, paintRow, selectRow, t } from "./theme.ts";
import { windowStart } from "./views.ts";

export const PINS_PATH = "/api/pins?all=1";

export interface PinsState {
  pins: Pin[];
  sel: number;
  query: string;
  /** The filter box has the keys; Enter keeps the words and Esc drops them. */
  typing: boolean;
}

export const startPins = (pins: Pin[]): PinsState => ({ pins, sel: 0, query: "", typing: false });

export const shownPins = (s: PinsState): Pin[] => filterPins(s.pins, s.query);

/** A session read from the pinned message on, oldest first, as a search hit opens; `o` in the transcript loads what came before. */
export const pinPath = (p: Pin): string => `/api/sessions/${encodeURIComponent(p.session)}?after=${p.at}&limit=40`;

const stamp = (ts: string): string => (ts ? new Date(ts).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "");

/** ↑↓ choose, `/` filters; "open" and "back" are for the caller to act on. */
export function pinsKey(s: PinsState, k: string): "open" | "back" | null {
  if (s.typing) {
    if (k === "esc") (s.query = ""), (s.typing = false);
    else if (k === "enter") s.typing = false;
    else if (k === "backspace") s.query = [...s.query].slice(0, -1).join("");
    else if ([...k].length === 1) s.query += k;
    s.sel = 0;
    return null;
  }
  const last = Math.max(0, shownPins(s).length - 1);
  if (k === "q") return "back";
  if (k === "esc") {
    if (s.query === "") return "back";
    (s.query = ""), (s.sel = 0);
  } else if (k === "enter") return shownPins(s).length ? "open" : null;
  else if (k === "up" || k === "k") s.sel = Math.max(0, s.sel - 1);
  else if (k === "down" || k === "j") s.sel = Math.min(last, s.sel + 1);
  else if (k === "pgup") s.sel = Math.max(0, s.sel - 10);
  else if (k === "pgdn") s.sel = Math.min(last, s.sel + 10);
  else if (k === "g") s.sel = 0;
  else if (k === "G") s.sel = last;
  else if (k === "/") s.typing = true;
  return null;
}

/** Each pin is two rows: where it came from, then what was pinned. */
export function pinLines(s: PinsState, rows: number, w: number): string[] {
  const shown = shownPins(s);
  const head = [`  ${t.accent("Pinned")}  ${t.muted(s.query ? `${shown.length}/${s.pins.length}` : `${s.pins.length}`)}`];
  if (s.typing || s.query) head.push(paintRow(`${t.cyan("/")}${t.fg(s.query)}${s.typing ? t.cyan("▌") : ""}`, w, PALETTE.darkTitanium));
  if (!s.pins.length) return [...head, t.muted("  Nothing pinned yet. Pin a message under it in a transcript on the phone.")];
  if (!shown.length) return [...head, t.muted("  No pinned message matches.")];
  const room = Math.max(1, Math.floor((rows - head.length) / 2));
  const first = windowStart(s.sel, shown.length, room * 2, 2);
  const body = shown.slice(first, first + room).flatMap((p, n) => {
    const on = first + n === s.sel;
    const who = [p.project ?? p.session.slice(0, 8), p.title, pinWho(p.kind), stamp(p.ts)].filter(Boolean).join(" · ");
    return [selectRow(t.muted(who), on, w), selectRow(`  ${t.fg((p.snippet || "(no text)").replace(/\s+/g, " "))}`, on, w)];
  });
  return [...head, ...body];
}

export const pinsHint = (s: PinsState): string => (s.typing ? "type to filter · Enter keep · Esc clear" : `↑↓ choose · Enter read from it · / filter${s.query ? " · Esc clear" : ""} · q back`);
