// The phone's Recent alerts in the text client: every notification of the last week, newest first, including those a snooze or
// a pane's mute held back, so "what did I miss?" has an answer in a terminal too. Enter opens what an alert was about;
// `x` empties the list after a yes, as the phone's Clear does.

import { alertSub, filterAlerts } from "../web/src/logic.ts";
import type { AlertItem } from "../web/src/types.ts";
import { PALETTE, paintRow, selectRow, t } from "./theme.ts";
import { windowStart } from "./views.ts";

export const ALERTS_PATH = "/api/alerts";

export interface AlertsState {
  alerts: AlertItem[];
  sel: number;
  query: string;
  /** The filter box has the keys; Enter keeps the words and Esc drops them. */
  typing: boolean;
  /** Only the alerts a snooze or a mute kept back, as the phone's *Held* chip shows. */
  heldOnly: boolean;
}

export const startAlerts = (alerts: AlertItem[]): AlertsState => ({ alerts, sel: 0, query: "", typing: false, heldOnly: false });

export const shownAlerts = (s: AlertsState): AlertItem[] => filterAlerts(s.alerts, s.heldOnly, s.query);

/** Where an alert leads, as the phone's tap does (`alertRoute`): its pane, else one of the screens a tab here stands for. */
export function alertTarget(a: AlertItem): { pane: string } | { tab: "stats" | "inbox" | "monitor" } | null {
  if (a.paneId) return { pane: a.paneId };
  return a.view ? { tab: a.view } : null;
}

export const CLEAR_ALERTS_QUESTION = "Clear the list of recent alerts? (y/n)";

/** ↑↓ choose, `/` filters, `H` keeps the held ones, `x` clears the list; "open", "clear" and "back" are for the caller to act on. */
export function alertsKey(s: AlertsState, k: string): "open" | "clear" | "back" | null {
  if (s.typing) {
    if (k === "esc") (s.query = ""), (s.typing = false);
    else if (k === "enter") s.typing = false;
    else if (k === "backspace") s.query = [...s.query].slice(0, -1).join("");
    else if ([...k].length === 1) s.query += k;
    s.sel = 0;
    return null;
  }
  const last = Math.max(0, shownAlerts(s).length - 1);
  if (k === "q") return "back";
  if (k === "esc") {
    if (s.query === "" && !s.heldOnly) return "back";
    (s.query = ""), (s.heldOnly = false), (s.sel = 0);
  } else if (k === "enter") return shownAlerts(s).length ? "open" : null;
  else if (k === "up" || k === "k") s.sel = Math.max(0, s.sel - 1);
  else if (k === "down" || k === "j") s.sel = Math.min(last, s.sel + 1);
  else if (k === "pgup") s.sel = Math.max(0, s.sel - 10);
  else if (k === "pgdn") s.sel = Math.min(last, s.sel + 10);
  else if (k === "g") s.sel = 0;
  else if (k === "G") s.sel = last;
  else if (k === "/") s.typing = true;
  else if (k === "H") (s.heldOnly = !s.heldOnly), (s.sel = 0);
  else if (k === "x") return s.alerts.length ? "clear" : null;
  return null;
}

/** Each alert is two rows: what it was and when, then its text. */
export function alertLines(s: AlertsState, rows: number, w: number, now = Date.now()): string[] {
  const shown = shownAlerts(s);
  const filtered = s.query !== "" || s.heldOnly;
  const head = [`  ${t.accent("Recent alerts")}  ${t.muted(filtered ? `${shown.length}/${s.alerts.length}${s.heldOnly ? " · held only" : ""}` : `${s.alerts.length}`)}`];
  if (s.typing || s.query) head.push(paintRow(`${t.cyan("/")}${t.fg(s.query)}${s.typing ? t.cyan("▌") : ""}`, w, PALETTE.darkTitanium));
  if (!s.alerts.length) return [...head, t.muted("  Nothing has been sent this week.")];
  if (!shown.length) return [...head, t.muted("  No alert matches.")];
  const room = Math.max(1, Math.floor((rows - head.length) / 2));
  const first = windowStart(s.sel, shown.length, room * 2, 2);
  const body = shown.slice(first, first + room).flatMap((a, n) => {
    const on = first + n === s.sel;
    const held = a.held || a.muted;
    return [
      selectRow(`${held ? t.orange("●") : t.muted("●")} ${t.fg(a.title)}  ${t.muted(alertSub(a, now))}`, on, w),
      selectRow(`  ${t.soft((a.body || "").replace(/\s+/g, " "))}`, on, w),
    ];
  });
  return [...head, ...body];
}

export const alertsHint = (s: AlertsState): string =>
  s.typing ? "type to filter · Enter keep · Esc clear" : `↑↓ choose · Enter open it · / filter · H ${s.heldOnly ? "all" : "held only"} · x clear the list${s.query || s.heldOnly ? " · Esc clear filter" : ""} · q back`;
