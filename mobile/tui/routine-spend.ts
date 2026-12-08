// What each routine's agents spent in the Stats range, under the per-agent table (GET /api/stats/routines), as the phone's Stats lists it.

import { compact, money } from "../web/src/logic.ts";
import { c, clip, pad } from "./term.ts";

export interface RoutineSpendRow {
  routine: string;
  requests: number;
  cost: number;
  tokens: number;
}

/** A heading and one row per routine, most expensive first as the server sorts them; nothing at all when no routine spent anything. */
export function routineSpendLines(rows: RoutineSpendRow[], w: number): string[] {
  if (rows.length === 0) return [];
  const name = Math.min(28, Math.max(10, w - 36));
  const row = (n: string, req: string, cost: string, tok: string) => `${pad(n, name)}${pad(req, 12, true)}${pad(cost, 12, true)}${pad(tok, 12, true)}`;
  const out = ["", c.dim(row("Routines", "Requests", "Cost", "Tokens"))];
  for (const r of rows) out.push(row(clip(r.routine, name - 1), compact(r.requests), r.cost > 0 ? money(r.cost) : "n/a", compact(r.tokens)));
  return out.map((l) => clip(l, w));
}
