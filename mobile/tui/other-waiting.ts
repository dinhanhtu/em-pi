// The phone's "needs you" banner inside an open pane, which hides the bottom bar: another agent pane that waits on you (a tmux or a
// rex `rx:` one alike) is named under the title, and `o` opens it, or the Panes list when several wait. The wording and the choice
// of panes are the phone's own (otherWaitingNotice).
import type { Pane } from "../web/src/types.ts";
import { otherWaitingNotice } from "../web/src/logic.ts";
import { PALETTE, paintRow, t } from "./theme.ts";

export type OtherWaiting = { label: string; /** The one pane waiting, or null when there are several. */ id: string | null };

export function otherWaiting(panes: Pane[], openId: string): OtherWaiting | null {
  const notice = otherWaitingNotice(panes, openId);
  if (!notice) return null;
  const one = /^#\/pane\/(.+)$/.exec(notice.href);
  return { label: notice.label, id: one ? decodeURIComponent(one[1]!) : null };
}

export function otherWaitingRow(n: OtherWaiting, w: number): string {
  return paintRow(`${t.orange("●")} ${t.fg(n.label)} ${t.muted(n.id ? "· o opens it" : "· o lists them")}`, w, PALETTE.darkTitanium);
}
