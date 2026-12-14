// Session totals (cost, tokens) for the agent a pane runs, shown on the pane list.
// omp panes already have their session file from the prompt lookup, so their totals are a
// map lookup. Claude Code and agy panes need a process scan to find their directory, so
// that runs in the background and is cached, like the prompt lookup.

import { agyDir, agySessForCwd, listAgySessions } from "./agy-sessions.ts";
import { agyTokenTotals } from "./agy-totals.ts";
import { claudeSessForCwd, findClaudeSession, listClaudeSessions } from "./claude-sessions.ts";
import { claudeTokenTotals } from "./claude-usage.ts";
import { agentCwdForPane } from "./proctree.ts";
import { sessionTotals, totalsOfSession } from "./session-totals.ts";
import { refreshStats } from "./stats.ts";
import type { PaneInfo } from "./panes.ts";

export interface PaneTotals {
  cost: number | null; // null: the agent records no price
  tokens: number;
  /** Fresh input and output tokens, where the agent logs them; the rest of `tokens` is cache. */
  input?: number;
  output?: number;
}

const TTL_MS = 20_000;
/** A Claude Code pane's session log, found with its totals. */
export interface PaneLog {
  id: string;
  file: string;
}

interface Found {
  totals: PaneTotals | null;
  log: PaneLog | null;
}

const cache = new Map<string, { at: number; found: Found; refreshing: boolean }>();
const none: Found = { totals: null, log: null };

async function lookup(pane: PaneInfo, agent: "claude" | "agy"): Promise<Found> {
  const cwd = await agentCwdForPane(pane, agent);
  if (agent === "claude") {
    const s = claudeSessForCwd(listClaudeSessions(200), cwd);
    if (!s) return none;
    const file = findClaudeSession(s.id)?.file;
    return { totals: { cost: s.cost, tokens: (await claudeTokenTotals()).get(s.id) ?? 0 }, log: file ? { id: s.id, file } : null };
  }
  const s = agySessForCwd(listAgySessions(200, agyDir()), cwd);
  return s ? { totals: { cost: null, tokens: agyTokenTotals().get(s.id) ?? 0 }, log: null } : none;
}

/** Totals now for an omp pane whose session file is known. */
export function ompPaneTotals(file: string | null): PaneTotals | null {
  if (!file) return null;
  void refreshStats(0); // throttled to once a minute; the next poll sees the new numbers
  const t = totalsOfSession(sessionTotals(), file);
  return t.tokens > 0 ? t : null;
}

/** Cached lookup for a direct Claude Code or agy pane; refreshed in the background when stale. */
function direct(pane: PaneInfo, agent: string | null, now: number): Found {
  if (agent !== "claude" && agent !== "agy") return none;
  const hit = cache.get(pane.paneId);
  if (hit && (hit.refreshing || now - hit.at < TTL_MS)) return hit.found;
  const entry = { at: now, found: hit?.found ?? none, refreshing: true };
  cache.set(pane.paneId, entry);
  lookup(pane, agent)
    .then((found) => Object.assign(entry, { found }))
    .catch(() => {})
    .finally(() => Object.assign(entry, { at: Date.now(), refreshing: false }));
  return entry.found;
}

export const directPaneTotals = (pane: PaneInfo, agent: string | null, now = Date.now()): PaneTotals | null => direct(pane, agent, now).totals;

/** The session log of a Claude Code pane, once its lookup has run. */
export const claudePaneLog = (pane: PaneInfo, agent: string | null, now = Date.now()): PaneLog | null => (agent === "claude" ? direct(pane, agent, now).log : null);
