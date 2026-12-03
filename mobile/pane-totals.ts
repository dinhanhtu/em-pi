// Session totals (cost, tokens) for the agent a pane runs, shown on the pane list.
// omp panes already have their session file from the prompt lookup, so their totals are a
// map lookup. Claude Code and agy panes need a process scan to find their directory, so
// that runs in the background and is cached, like the prompt lookup.

import { agyDir, agySessForCwd, listAgySessions } from "./agy-sessions.ts";
import { agyTokenTotals } from "./agy-totals.ts";
import { claudeSessForCwd, listClaudeSessions } from "./claude-sessions.ts";
import { claudeTokenTotals } from "./claude-usage.ts";
import { agentCwdForPane } from "./proctree.ts";
import { sessionTotals, totalsOfSession } from "./session-totals.ts";
import { refreshStats } from "./stats.ts";
import type { PaneInfo } from "./tmux.ts";

export interface PaneTotals {
  cost: number | null; // null: the agent records no price
  tokens: number;
}

const TTL_MS = 20_000;
const cache = new Map<string, { at: number; totals: PaneTotals | null; refreshing: boolean }>();

async function lookup(pane: PaneInfo, agent: "claude" | "agy"): Promise<PaneTotals | null> {
  const cwd = await agentCwdForPane(pane, agent);
  if (agent === "claude") {
    const s = claudeSessForCwd(listClaudeSessions(200), cwd);
    return s ? { cost: s.cost, tokens: (await claudeTokenTotals()).get(s.id) ?? 0 } : null;
  }
  const s = agySessForCwd(listAgySessions(200, agyDir()), cwd);
  return s ? { cost: null, tokens: agyTokenTotals().get(s.id) ?? 0 } : null;
}

/** Totals now for an omp pane whose session file is known. */
export function ompPaneTotals(file: string | null): PaneTotals | null {
  if (!file) return null;
  void refreshStats(0); // throttled to once a minute; the next poll sees the new numbers
  const t = totalsOfSession(sessionTotals(), file);
  return t.tokens > 0 ? t : null;
}

/** Cached totals for a direct Claude Code or agy pane; refreshed in the background when stale. */
export function directPaneTotals(pane: PaneInfo, agent: string | null, now = Date.now()): PaneTotals | null {
  if (agent !== "claude" && agent !== "agy") return null;
  const hit = cache.get(pane.paneId);
  if (hit && (hit.refreshing || now - hit.at < TTL_MS)) return hit.totals;
  const entry = { at: now, totals: hit?.totals ?? null, refreshing: true };
  cache.set(pane.paneId, entry);
  lookup(pane, agent)
    .then((totals) => Object.assign(entry, { totals }))
    .catch(() => {})
    .finally(() => Object.assign(entry, { at: Date.now(), refreshing: false }));
  return entry.totals;
}
