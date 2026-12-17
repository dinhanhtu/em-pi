// Which past sessions are open in a pane right now, so the Sessions list can mark them and jump to the pane.
// omp is exact (the session its process holds open); Claude Code and agy are the newest session in the agent's folder.

import { agyDir, agySessForCwd, listAgySessions, type AgySession } from "./agy-sessions.ts";
import { claudeSessForCwd, listClaudeSessions, type ClaudeSession } from "./claude-sessions.ts";
import { resolveOmpTargets, type OmpTarget } from "./detect.ts";
import { sessionForPane } from "./pane-session.ts";
import { agentCwdForPane } from "./proctree.ts";
import { listPanes, type PaneInfo } from "./panes.ts";

export interface OpenSession {
  id: string;
  paneId: string;
  agent: "omp" | "claude" | "agy";
  label: string; // the pane's tmux address, for the button
}

export interface Deps {
  panes: () => Promise<PaneInfo[]>;
  ompTargets: (panes: PaneInfo[]) => Promise<Map<string, OmpTarget>>;
  ompSession: (pane: PaneInfo, target: OmpTarget) => Promise<{ id: string } | null>;
  agentCwd: (pane: PaneInfo, comm: string) => Promise<string>;
  claude: () => ClaudeSession[];
  agy: () => AgySession[];
}

const live: Deps = {
  panes: listPanes,
  ompTargets: resolveOmpTargets,
  ompSession: sessionForPane,
  agentCwd: agentCwdForPane,
  claude: () => listClaudeSessions(200),
  agy: () => listAgySessions(200, agyDir()),
};

export async function findOpenSessions(deps: Deps = live): Promise<OpenSession[]> {
  const panes = await deps.panes();
  const targets = await deps.ompTargets(panes);
  const found: OpenSession[] = [];
  let claude: ClaudeSession[] | null = null;
  let agy: AgySession[] | null = null;
  for (const pane of panes) {
    const label = pane.target;
    const target = targets.get(pane.paneId);
    if (target) {
      const info = await deps.ompSession(pane, target);
      if (info) found.push({ id: info.id, paneId: pane.paneId, agent: "omp", label });
    } else if (pane.command === "claude") {
      const s = claudeSessForCwd((claude ??= deps.claude()), await deps.agentCwd(pane, "claude"));
      if (s) found.push({ id: s.id, paneId: pane.paneId, agent: "claude", label });
    } else if (pane.command === "agy") {
      const s = agySessForCwd((agy ??= deps.agy()), await deps.agentCwd(pane, "agy"));
      if (s) found.push({ id: s.id, paneId: pane.paneId, agent: "agy", label });
    }
  }
  return found;
}

// Short, because the list is read right after a Resume: a long cache kept showing the new pane as closed.
const TTL_MS = 4_000;
let cached: { at: number; rows: Promise<OpenSession[]> } | null = null;

/** Shared for a few seconds: finding each pane's session scans the process list, and several phones may poll. */
export function openSessions(now = Date.now(), find: () => Promise<OpenSession[]> = findOpenSessions): Promise<OpenSession[]> {
  if (!cached || now - cached.at > TTL_MS) {
    const rows = find();
    cached = { at: now, rows };
    rows.catch(() => (cached = null));
  }
  return cached.rows;
}

/** A pane was just opened: the next read must look again instead of answering from before it. */
export function forgetOpenSessions(): void {
  cached = null;
}
