// The permission dialog of an agent pane in the text client, answered by number as the phone's panel answers by button
// (GET/POST /api/panes/:id/approval). The raw y/n keys only suit dialogs that happen to take them; this reads the dialog.

import { choiceOf } from "../web/src/approvalLogic.ts";
import { canApprove } from "../web/src/logic.ts";
import type { Approval } from "../web/src/types.ts";
import type { Api } from "./api.ts";
import { PALETTE, roundBox, t } from "./theme.ts";

/** What is shown, and the dialog just answered: the agent redraws for a moment, so that same dialog stays hidden meanwhile. */
export type PaneApproval = { shown: Approval | null; answered?: { id: string; until: number } };

const GRACE_MS = 4000;
const DETAIL_ROWS = 4;

const path = (paneId: string) => `/api/panes/${encodeURIComponent(paneId)}/approval`;

/** The dialog now on screen, or null: a pane without one, a failed read (the screen itself is still shown) or one answered a moment ago. */
export async function readApproval(api: Api, paneId: string, agent: string | null, prev?: PaneApproval, now = Date.now()): Promise<PaneApproval> {
  if (!canApprove(agent)) return { shown: null };
  const r = await api.get<{ approval: Approval | null }>(path(paneId)).catch(() => null);
  const answered = prev?.answered && prev.answered.until > now ? prev.answered : undefined;
  const a = r?.approval ?? null;
  return { shown: a && a.id !== answered?.id ? a : null, answered };
}

/** The row a digit key names (1 is the first), as the server's choice; null for any other key or a row that is not there. */
export function approvalChoice(a: Approval, key: string): ReturnType<typeof choiceOf> | null {
  const i = /^[1-9]$/.test(key) ? Number(key) - 1 : -1;
  return i >= 0 && i < a.options.length ? choiceOf(a, i) : null;
}

/** Sends the choice. The dialog id goes with it so a stale answer cannot land on a different command. */
export async function answerApproval(api: Api, paneId: string, a: Approval, choice: ReturnType<typeof choiceOf>, now = Date.now()): Promise<PaneApproval> {
  await api.post(path(paneId), { id: a.id, choice });
  return { shown: null, answered: { id: a.id, until: now + GRACE_MS } };
}

export function approvalLines(a: Approval, w: number): string[] {
  const detail = a.detail.split("\n").filter((l) => l.trim() !== "").slice(0, DETAIL_ROWS);
  const rows = a.options.slice(0, 9).map((o, i) => `${t.cyan(String(i + 1))} ${t.fg(o)}`);
  const inner = [t.orange(a.question), ...detail.map((l) => t.soft(l)), rows.join("  ")];
  return roundBox(inner, w, "Permission", PALETTE.orange, PALETTE.darkTitanium);
}
