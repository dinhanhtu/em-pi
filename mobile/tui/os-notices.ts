// The phone's "From your PC" list in the text client: the desktop notifications the server heard on the PC's bus
// (os-notices.ts), unread first, so what a terminal user missed while in another window has an answer here too.
// Enter marks the shown one read, `M` every unread one, `u` brings a read one back; `x` drops the read ones after a yes.

import { agoLabel } from "../web/src/logic.ts";
import type { Api } from "./api.ts";
import { selectRow, t } from "./theme.ts";
import { windowStart } from "./views.ts";

export const NOTICES_PATH = "/api/os-notices";

export interface Notice {
  id: string;
  at: number;
  app: string;
  title: string;
  body: string;
  readAt: number | null;
}

export interface NoticesState {
  notices: Notice[];
  sel: number;
  /** The read ones are hidden until `H`, as the phone folds them under *Read*. */
  showRead: boolean;
}

export const startNotices = (notices: Notice[]): NoticesState => ({ notices, sel: 0, showRead: false });

export const shownNotices = (s: NoticesState): Notice[] => (s.showRead ? s.notices : s.notices.filter((n) => n.readAt === null));

/** Keeps the cursor on a row after the list changed under it. */
export function setNotices(s: NoticesState, notices: Notice[]): void {
  s.notices = notices;
  s.sel = Math.min(s.sel, Math.max(0, shownNotices(s).length - 1));
}

export const unreadNotices = (notices: Notice[]): number => notices.filter((n) => n.readAt === null).length;

/** The Inbox's line for the notices the PC sent and nobody read; nothing at all when none wait. */
export const noticesLine = (unread: number): string[] =>
  unread > 0 ? ["", `${t.orange("●")} ${t.fg(`${unread} unread from your PC`)} ${t.muted("· N reads them")}`] : [];

export const CLEAR_READ_QUESTION = "Drop the notices already marked read? (y/n)";

/** ↑↓ choose; "read", "unread", "readAll", "clear" and "reload" are for the caller to send. */
export function noticesKey(s: NoticesState, k: string): "back" | "read" | "unread" | "readAll" | "clear" | "reload" | null {
  const shown = shownNotices(s);
  const last = Math.max(0, shown.length - 1);
  const at = shown[s.sel];
  if (k === "q" || k === "esc") return "back";
  if (k === "r") return "reload";
  if (k === "enter" || k === "m") return at && at.readAt === null ? "read" : null;
  if (k === "u") return at && at.readAt !== null ? "unread" : null;
  if (k === "M") return s.notices.some((n) => n.readAt === null) ? "readAll" : null;
  if (k === "x") return s.notices.some((n) => n.readAt !== null) ? "clear" : null;
  if (k === "H") (s.showRead = !s.showRead), (s.sel = Math.min(s.sel, Math.max(0, shownNotices(s).length - 1)));
  else if (k === "up" || k === "k") s.sel = Math.max(0, s.sel - 1);
  else if (k === "down" || k === "j") s.sel = Math.min(last, s.sel + 1);
  else if (k === "pgup") s.sel = Math.max(0, s.sel - 10);
  else if (k === "pgdn") s.sel = Math.min(last, s.sel + 10);
  else if (k === "g") s.sel = 0;
  else if (k === "G") s.sel = last;
  return null;
}

/** Marks notices read (or unread), then returns the list as the server now has it. */
export async function markNotices(api: Api, ids: string[], read: boolean): Promise<Notice[]> {
  await api.post(`${NOTICES_PATH}/read`, { ids, read });
  return (await api.get<{ notices: Notice[] }>(NOTICES_PATH)).notices;
}

export async function clearReadNotices(api: Api): Promise<Notice[]> {
  await api.post(`${NOTICES_PATH}/clear`);
  return (await api.get<{ notices: Notice[] }>(NOTICES_PATH)).notices;
}

/** Each notice is two rows: the app, its title and when, then the text. */
export function noticeLines(s: NoticesState, rows: number, w: number, now = Date.now()): string[] {
  const unread = unreadNotices(s.notices);
  const head = [`  ${t.accent("From your PC")}  ${t.muted(`${unread} unread${s.notices.length > unread ? ` · ${s.notices.length - unread} read${s.showRead ? "" : " (H shows them)"}` : ""}`)}`];
  const shown = shownNotices(s);
  if (!shown.length) return [...head, t.muted(s.notices.length ? "  Nothing unread." : "  The PC has sent no notifications in the last two weeks.")];
  const room = Math.max(1, Math.floor((rows - head.length) / 2));
  const first = windowStart(s.sel, shown.length, room * 2, 2);
  const body = shown.slice(first, first + room).flatMap((n, i) => {
    const on = first + i === s.sel;
    const dot = n.readAt === null ? t.orange("●") : t.muted("●");
    return [
      selectRow(`${dot} ${t.fg(n.title || n.app)}  ${t.muted(`${n.title ? `${n.app} · ` : ""}${agoLabel(n.at, now)}`)}`, on, w),
      selectRow(`  ${t.soft((n.body || "").replace(/\s+/g, " "))}`, on, w),
    ];
  });
  return [...head, ...body];
}

export const noticesHint = (s: NoticesState): string => {
  const at = shownNotices(s)[s.sel];
  return `↑↓ choose · ${at?.readAt === null ? "Enter mark read" : at ? "u mark unread" : "r read again"} · M all read · H ${s.showRead ? "hide read" : "show read"} · x drop the read · q back`;
};
