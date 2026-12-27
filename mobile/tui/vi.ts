// `d` in an open agent pane (dịch; U already relaunches): the agent's last reply in Vietnamese, as the phone's VI button on a pane card shows it
// (POST /api/translate, ui/ReplyFoot.tsx). The text is the card's own reply, so both screens translate the same words.

import { projectOf } from "../web/src/logic.ts";
import type { Pane } from "../web/src/types.ts";
import type { Api } from "./api.ts";
import { wrap } from "./term.ts";
import { t } from "./theme.ts";

export interface ViState {
  text: string;
  from: number;
  at?: number;
}

/** The words the phone's card puts under VI: the markdown reply when the server kept it, else the plain one. */
export const replyOf = (p: Pane | undefined): string => (p?.lastReplyMd ?? p?.lastReply ?? "").trim();

/**
 * The reply in Vietnamese, or the reason it cannot be. The phone keeps the English words when the helper is down; a
 * terminal has no card to fall back on, so it says so instead of showing the English as if it were translated.
 */
export async function translateReply(api: Api, p: Pane): Promise<ViState | { error: string }> {
  const text = replyOf(p);
  if (!text) return { error: "This pane has no reply to translate yet." };
  const r = await api.post<{ vi?: string }>("/api/translate", { text, project: projectOf(p.cwd) }).catch((err: Error) => err);
  if (r instanceof Error) return { error: r.message };
  return r.vi?.trim() ? { text: r.vi, from: 0 } : { error: "The translator gave nothing back." };
}

export const viLines = (text: string, w: number): string[] => wrap(text, Math.max(8, w - 4)).map((l) => `  ${t.fg(l)}`);

export const viHint = "↑↓ PgUp/PgDn scroll · g/G top/bottom · y copy it · q back to the pane";
