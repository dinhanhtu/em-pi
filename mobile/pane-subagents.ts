// The sub-agents a pane's agent has run lately, for the pane card: who spawned whom, and which are still going.
// A sub-agent's own transcript keeps growing while it works, so a recent write is what "working" means here.
import { basename } from "node:path";
import { childId, spawners, subagentFiles } from "./claude-subagents.ts";
import { ompSubagents } from "./omp-subagents.ts";
import { WINDOW_MS } from "./pane-activity.ts";
import { UUID_RE } from "./sessions.ts";

export interface PaneSub {
  id: string;
  name: string;
  parent: string | null; // another sub-agent of the same pane; null when the pane's own agent spawned it
  working: boolean;
}

export const LIVE_MS = 15_000;
const MAX_SUBS = 12;

interface Seen extends PaneSub {
  mtime: number;
}

/** Pure: the newest sub-agents that wrote within the strip's window, oldest first; one whose spawner dropped out hangs from the agent. */
export function recentSubs(all: Seen[], now: number): PaneSub[] {
  const kept = all.filter((s) => now - s.mtime < WINDOW_MS).slice(-MAX_SUBS);
  const ids = new Set(kept.map((s) => s.id));
  return kept.map((s) => ({ id: s.id, name: s.name, parent: s.parent && ids.has(s.parent) ? s.parent : null, working: now - s.mtime < LIVE_MS }));
}

export function ompPaneSubs(file: string, now: number): PaneSub[] {
  const uuid = /_([0-9a-f-]{36})\.jsonl$/i.exec(basename(file))?.[1];
  if (!uuid || !UUID_RE.test(uuid)) return [];
  const subs = ompSubagents(file, uuid);
  return recentSubs(subs.map((s) => ({ id: s.id, name: s.name, parent: s.parent === uuid ? null : s.parent, working: false, mtime: s.mtime })), now);
}

const owners = new Map<string, { key: string; by: Map<string, string> }>();

export function claudePaneSubs(log: { file: string; id: string }, now: number): PaneSub[] {
  const files = subagentFiles(log.file, log.id);
  if (files.length === 0) return [];
  // Finding who spawned whom reads whole transcripts; the answer only changes when a sub-agent appears.
  const key = files.map((f) => f.agentId).join(",");
  let hit = owners.get(log.file);
  if (hit?.key !== key) owners.set(log.file, (hit = { key, by: spawners(files) }));
  const by = hit.by;
  return recentSubs(
    files.map((f) => ({ id: childId(log.id, f.agentId), name: f.description || f.agentType || f.agentId, parent: by.has(f.agentId) ? childId(log.id, by.get(f.agentId)!) : null, working: false, mtime: f.mtime })),
    now,
  );
}
