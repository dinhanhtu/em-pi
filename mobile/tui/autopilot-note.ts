// What autopilot did or will do in a pane, as rows under its card in the pane list, as the phone's card shows it: autopilot answers
// or leaves a question while nobody is at the screen, and a person at a terminal needs to see which one it did to which pane, and
// how long a waiting question has left before it answers, whether the pane is a tmux one or a rex `rx:` block.

import { autopilotText, autopilotWaitText } from "../web/src/autopilotNote.ts";
import { timeAgo } from "../web/src/logic.ts";
import type { Pane } from "../web/src/types.ts";
import { clip } from "./term.ts";
import { PALETTE, paintRow, t } from "./theme.ts";

const TONE = { answered: t.green, left: t.orange, resolved: t.muted, waiting: t.cyan } as const;

/**
 * The countdown (as of the last poll, which comes every few seconds) and the last thing autopilot did, a row each, in the lit
 * style of the card when it is the selected one.
 */
export function autopilotRows(p: Pick<Pane, "autopilot" | "autopilotIn">, on: boolean, w: number, now = Date.now()): string[] {
  const rows: string[] = [];
  if (p.autopilotIn != null) rows.push(TONE.waiting(autopilotWaitText(Math.ceil(Math.max(0, p.autopilotIn) / 1000))));
  if (p.autopilot) rows.push(TONE[p.autopilot.action](`${autopilotText(p.autopilot)} · ${timeAgo(p.autopilot.at, now)}`));
  return rows.map((r) => (on ? paintRow(`${t.blue("│")}   ${r}`, w, PALETTE.brushedTitanium) : clip(`    ${r}`, w)));
}
