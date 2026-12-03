// Claude Code sub-agents. A session that delegates work gets a sibling directory,
//   <project>/<session-uuid>/subagents/agent-<agentId>.jsonl  (+ agent-<agentId>.meta.json)
// holding each sub-agent's own transcript. The layout is flat at every nesting depth, so
// sub-agents of sub-agents sit beside the rest and show here as one list under the session.
// A sub-agent's dashboard id is "<session-uuid>--<agentId>".

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

const AGENT_ID = /^[A-Za-z0-9_-]{4,64}$/;
const CHILD_ID = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})--([A-Za-z0-9_-]{4,64})$/i;
const MAX_META = 16 * 1024;

export const childId = (parent: string, agentId: string): string => `${parent}--${agentId}`;

/** The session and agent an id names, or null: only these two shapes ever reach a path. */
export function parseChildId(id: string): { parent: string; agentId: string } | null {
  const m = CHILD_ID.exec(id);
  return m ? { parent: m[1]!, agentId: m[2]! } : null;
}

export interface SubagentFile {
  agentId: string;
  file: string;
  agentType: string; // what it was spawned as, e.g. "general-purpose"
  description: string; // the task description from the parent's call
  toolUseId: string; // the tool call that started it, found in the transcript of whoever made it
  mtime: number;
}

type Meta = Pick<SubagentFile, "agentType" | "description" | "toolUseId">;
const NO_META: Meta = { agentType: "", description: "", toolUseId: "" };

function readMeta(file: string): Meta {
  try {
    if (statSync(file).size > MAX_META) return NO_META;
    const m = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
    const str = (k: string): string => (typeof m[k] === "string" ? (m[k] as string) : "");
    return { agentType: str("agentType"), description: str("description"), toolUseId: str("toolUseId") };
  } catch {
    return NO_META;
  }
}

/** Sub-agent transcripts of the session stored at `parentFile`, oldest first. */
export function subagentFiles(parentFile: string, parentId: string): SubagentFile[] {
  const dir = join(dirname(parentFile), parentId, "subagents");
  if (!existsSync(dir)) return [];
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  const out: SubagentFile[] = [];
  for (const name of names) {
    const m = /^agent-(.+)\.jsonl$/.exec(name);
    if (!m || !AGENT_ID.test(m[1]!)) continue;
    const file = join(dir, name);
    const st = statSync(file, { throwIfNoEntry: false });
    if (st) out.push({ agentId: m[1]!, file, ...readMeta(join(dir, `agent-${m[1]}.meta.json`)), mtime: st.mtimeMs });
  }
  return out.sort((a, b) => a.mtime - b.mtime);
}

const calls = new Map<string, { sig: string; ids: Set<string> }>();

/** The ids of the tool calls a transcript made. */
function toolCalls(file: string): Set<string> {
  const st = statSync(file, { throwIfNoEntry: false });
  if (!st) return new Set();
  const sig = `${st.mtimeMs}:${st.size}`;
  const hit = calls.get(file);
  if (hit?.sig === sig) return hit.ids;
  const ids = new Set([...readFileSync(file, "utf8").matchAll(/"id":"(toolu_[A-Za-z0-9_]+)"/g)].map((m) => m[1]!));
  calls.set(file, { sig, ids });
  return ids;
}

/**
 * Who spawned each sub-agent. Claude Code files them all flat, so the nesting is recovered by
 * joining the tool call that started one (its manifest's toolUseId) to the transcript that made
 * it. A sub-agent no other transcript claims was spawned by the session itself, and is left out.
 */
export function spawners(files: SubagentFile[]): Map<string, string> {
  const out = new Map<string, string>();
  if (files.length < 2) return out;
  const made = files.map((f) => [f.agentId, toolCalls(f.file)] as const);
  for (const f of files) {
    const by = f.toolUseId ? made.find(([id, ids]) => id !== f.agentId && ids.has(f.toolUseId)) : undefined;
    if (by) out.set(f.agentId, by[0]);
  }
  return out;
}
