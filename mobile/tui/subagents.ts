// The sub-agents a session spawned, as the phone folds them under its card: `s` in a session's transcript lists them (newest
// first, nested, as recentSubAgents orders them) and Enter reads one. A rex agent runs its sub-agents out of sight, so this
// transcript is the only place a terminal can follow them. The list is GET /api/sessions/:id's `children`.

import type { Api } from "./api.ts";
import { queuedMove } from "./queued.ts";
import { t } from "./theme.ts";
import { recentSubAgents, usageLine } from "../web/src/logic.ts";
import type { SessionRow } from "../web/src/types.ts";

export interface SubAgentPick {
  rows: { row: SessionRow; depth: number }[];
  sel: number;
}

const flatten = (rows: SessionRow[], depth = 0): SubAgentPick["rows"] => rows.flatMap((row) => [{ row, depth }, ...flatten(row.children ?? [], depth + 1)]);

/** The session's sub-agents in the phone's order, every one of them (the phone's "all" view, not just the last three days). */
export const startSubAgents = (children: SessionRow[]): SubAgentPick => ({ rows: flatten(recentSubAgents(children, true)), sel: 0 });

/** One key in the list: the chosen sub-agent on Enter, "back" on Esc/q, null while still choosing. */
export function subAgentKey(p: SubAgentPick, k: string): SessionRow | "back" | null {
  if (k === "q" || k === "esc") return "back";
  if (k === "enter") return p.rows[p.sel]?.row ?? null;
  p.sel = queuedMove(p.sel, p.rows.length, k);
  return null;
}

export const subAgentLines = (p: SubAgentPick): string[] =>
  p.rows.map(({ row, depth }, i) => {
    const small = usageLine(row);
    return `${i === p.sel ? "\u203a" : " "} ${"  ".repeat(depth)}${row.agentName || row.title || row.id}${small ? t.muted(`  ${small}`) : ""}`;
  });

export const fetchSubAgents = (api: Api, sessionId: string): Promise<{ children?: SessionRow[] }> =>
  api.get(`/api/sessions/${encodeURIComponent(sessionId)}?limit=1`);
