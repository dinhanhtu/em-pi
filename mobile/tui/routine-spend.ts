// What each routine's agents spent in the Stats range, under the per-agent table (GET /api/stats/routines), as the phone's Stats lists it.

import { compact, money } from "../web/src/logic.ts";
import { clip, pad } from "./term.ts";
import { t } from "./theme.ts";

export interface RoutineSpendRow {
  routine: string;
  requests: number;
  cost: number;
  tokens: number;
}

/** "today $41.94 · 7d $78.65" for a routine's Inbox row; agy and Claude Code steps carry no price, so a routine of those shows tokens. Empty until the 7-day spend has loaded, and for a routine that has not run. */
export function spendLabel(today: RoutineSpendRow | undefined, week: RoutineSpendRow | undefined): string {
  if (!week) return "";
  const show = (s: RoutineSpendRow | undefined) => (s ? (s.cost > 0 ? money(s.cost) : `${compact(s.tokens)} tokens`) : "$0.00");
  return `today ${show(today)} · 7d ${show(week)}`;
}

/** A heading and one row per routine, most expensive first as the server sorts them; nothing at all when no routine spent anything. */
export function routineSpendLines(rows: RoutineSpendRow[], w: number): string[] {
  if (rows.length === 0) return [];
  const name = Math.min(28, Math.max(10, w - 36));
  const out = ["", `${t.accent(pad("Routines", name))}${t.cyan(pad("Requests", 12, true))}${t.cyan(pad("Cost", 12, true))}${t.cyan(pad("Tokens", 12, true))}`];
  for (const r of rows) {
    out.push(`${t.fg(pad(clip(r.routine, name - 1), name))}${t.soft(pad(compact(r.requests), 12, true))}${t.yellow(pad(r.cost > 0 ? money(r.cost) : "n/a", 12, true))}${t.cyan(pad(compact(r.tokens), 12, true))}`);
  }
  return out.map((l) => clip(l, w));
}
