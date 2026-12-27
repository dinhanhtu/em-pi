// Why a pane matched the Panes list's search when the card shows no sign of it: the word sits in the whole of the last reply or on
// the pane's screen, which is all a rex `rx:` block has to search (it has no session title or prompt to match). One row under the
// card says where and shows the word in its line, as the phone's card does with `searchHit`.

import { searchHit } from "../web/src/logic.ts";
import type { Pane } from "../web/src/types.ts";
import { clip } from "./term.ts";
import { PALETTE, paintRow, t } from "./theme.ts";

export function searchHitRows(p: Pane, query: string, on: boolean, w: number): string[] {
  const hit = searchHit(p, query);
  if (!hit) return [];
  const where = hit.where === "reply" ? "In the reply" : "On the screen";
  const line = `${t.muted(`${where}:`)} ${t.soft(hit.before)}${t.bold(t.yellow(hit.hit))}${t.soft(hit.after)}`;
  return [on ? paintRow(`${t.blue("│")}   ${line}`, w, PALETTE.brushedTitanium) : clip(`    ${line}`, w)];
}
