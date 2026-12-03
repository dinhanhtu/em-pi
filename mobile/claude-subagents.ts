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
  mtime: number;
}

function readMeta(file: string): { agentType: string; description: string } {
  try {
    if (statSync(file).size > MAX_META) return { agentType: "", description: "" };
    const m = JSON.parse(readFileSync(file, "utf8")) as { agentType?: unknown; description?: unknown };
    return { agentType: typeof m.agentType === "string" ? m.agentType : "", description: typeof m.description === "string" ? m.description : "" };
  } catch {
    return { agentType: "", description: "" };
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
