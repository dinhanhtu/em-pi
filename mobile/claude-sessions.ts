// Claude Code conversation listing and lookup.
// Layout: ~/.claude/projects/<encoded-cwd>/<session-uuid>.jsonl, one JSON object per line.

import { nestSubs } from "./nest.ts";
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { childId, parseChildId, spawners, subagentFiles, type SubagentFile } from "./claude-subagents.ts";
import { UUID_RE } from "./sessions.ts";

export const claudeDir = (env: Record<string, string | undefined> = process.env): string =>
  env.CLAUDE_DIR ?? join(homedir(), ".claude");

export interface ClaudeSession {
  id: string;
  project: string;
  cwd: string;
  title: string;
  updated: number;
  size: number;
  cost: number; // USD Claude Code recorded for the session, 0 when it recorded none
  agent: "claude";
  agentName?: string; // sub-agents: what it was spawned as
  parent?: string; // sub-agents: the session that spawned it
  children?: ClaudeSession[]; // sub-agents, oldest first
}

const HEAD_BYTES = 256 * 1024;
const TAIL_BYTES = 512 * 1024;

function slice(file: string, from: number, len: number): string {
  const fd = openSync(file, "r");
  try {
    const buf = Buffer.alloc(len);
    const n = readSync(fd, buf, 0, len, from);
    return buf.toString("utf8", 0, n);
  } finally {
    closeSync(fd);
  }
}

/** First user prompt line of a transcript head, used when Claude Code wrote no title. */
function firstPrompt(head: string): string {
  for (const line of head.split("\n")) {
    if (!line.includes('"type":"user"')) continue;
    try {
      const o = JSON.parse(line) as { isMeta?: boolean; message?: { content?: unknown } };
      const c = o.message?.content;
      const text = typeof c === "string" ? c : "";
      const first = text.split("\n").map((l) => l.trim()).find((l) => l && !l.startsWith("<") && !l.startsWith("---"));
      if (!o.isMeta && first) return first.slice(0, 120);
    } catch {}
  }
  return "";
}

/** Total cost Claude Code recorded for the session: the last cost-state line, which is cumulative. */
export function sessionCost(text: string): number {
  const at = text.lastIndexOf('"type":"cost-state"');
  if (at < 0) return 0;
  const end = text.indexOf("\n", at);
  const m = /"totalCostUSD":([0-9.eE+-]+)/.exec(text.slice(at, end < 0 ? undefined : end));
  return m ? Number(m[1]) || 0 : 0;
}

const cache = new Map<string, { sig: string; session: ClaudeSession }>();

function describe(file: string, id: string): ClaudeSession | null {
  const st = statSync(file, { throwIfNoEntry: false });
  if (!st) return null;
  const sig = `${st.mtimeMs}:${st.size}`;
  const hit = cache.get(file);
  if (hit?.sig === sig) return hit.session;
  const head = slice(file, 0, Math.min(st.size, HEAD_BYTES));
  const tail = st.size > HEAD_BYTES ? slice(file, Math.max(0, st.size - TAIL_BYTES), TAIL_BYTES) : head;
  // cost-state lines are written throughout, so the tail has one unless a very long reply followed the last.
  const cost = sessionCost(tail) || (st.size > TAIL_BYTES + HEAD_BYTES ? sessionCost(readFileSync(file, "utf8")) : 0);
  const cwd = /"cwd":"((?:[^"\\]|\\.)*)"/.exec(head)?.[1]?.replace(/\\\\/g, "\\") ?? "";
  const titles = [...tail.matchAll(/"aiTitle":"((?:[^"\\]|\\.)*)"/g)];
  let title = "";
  try {
    title = titles.length ? (JSON.parse(`"${titles[titles.length - 1]![1]}"`) as string) : "";
  } catch {}
  const session: ClaudeSession = {
    id,
    project: basename(cwd) || "claude",
    cwd,
    title: title.trim() || firstPrompt(head) || "(untitled)",
    updated: st.mtimeMs,
    size: st.size,
    cost,
    agent: "claude",
  };
  cache.set(file, { sig, session });
  return session;
}

function files(root: string): { file: string; id: string; mtime: number }[] {
  const projects = join(root, "projects");
  if (!existsSync(projects)) return [];
  const out: { file: string; id: string; mtime: number }[] = [];
  for (const dir of readdirSync(projects)) {
    let names: string[];
    try {
      names = readdirSync(join(projects, dir));
    } catch {
      continue;
    }
    for (const name of names) {
      const id = name.slice(0, -6);
      if (!name.endsWith(".jsonl") || !UUID_RE.test(id)) continue;
      const file = join(projects, dir, name);
      const st = statSync(file, { throwIfNoEntry: false });
      if (st) out.push({ file, id, mtime: st.mtimeMs });
    }
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}

/** A sub-agent as a session of its own: its transcript's head and tail, named by the task it was given. */
function describeSubagent(a: SubagentFile, session: string, parent: string): ClaudeSession | null {
  const s = describe(a.file, childId(session, a.agentId));
  return s && { ...s, title: a.description || s.title, agentName: a.agentType || "sub-agent", parent };
}

/** Every sub-agent of a session, flat, each naming the session or sub-agent that spawned it. */
function allSubagents(file: string, id: string): ClaudeSession[] {
  const agents = subagentFiles(file, id);
  const by = spawners(agents);
  return agents.flatMap((a) => describeSubagent(a, id, by.has(a.agentId) ? childId(id, by.get(a.agentId)!) : id) ?? []);
}

/** The newest `limit` sessions, plus any older one that has sub-agents, so those are never lost past the cut. */
export function listClaudeSessions(limit = 60, root = claudeDir()): ClaudeSession[] {
  const cap = Math.min(Math.max(limit, 1), 1000);
  return files(root).flatMap((f, i) => {
    const flat = allSubagents(f.file, f.id);
    if (i >= cap && flat.length === 0) return [];
    const s = describe(f.file, f.id);
    if (!s) return [];
    const kids = nestSubs(flat, f.id);
    return [kids.length ? { ...s, children: kids } : s];
  });
}

/** Only a session UUID, or a session UUID and an agent id of safe characters, reaches the file system: an id can never name a path. */
export function findClaudeSession(id: string, root = claudeDir()): (ClaudeSession & { file: string }) | null {
  const child = parseChildId(id);
  if (!UUID_RE.test(id) && !child) return null;
  const f = files(root).find((x) => x.id === (child ? child.parent : id));
  if (!f) return null;
  if (child) {
    const a = subagentFiles(f.file, f.id).find((x) => x.agentId === child.agentId);
    const s = a && allSubagents(f.file, f.id).find((x) => x.id === id);
    return a && s ? { ...s, file: a.file } : null;
  }
  const s = describe(f.file, f.id);
  return s ? { ...s, file: f.file } : null;
}

/** Everything below one session or sub-agent, flat, for its own page. */
export function claudeChildren(id: string, root = claudeDir()): ClaudeSession[] {
  const own = parseChildId(id);
  const f = files(root).find((x) => x.id === (own ? own.parent : id));
  if (!f) return [];
  const flat = allSubagents(f.file, f.id);
  const below = new Set([id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const s of flat) if (below.has(s.parent ?? "") && !below.has(s.id)) grew = !!below.add(s.id);
  }
  return flat.filter((s) => s.id !== id && below.has(s.id));
}

/** Pure: newest session started in this directory. */
export const claudeSessForCwd = (sessions: ClaudeSession[], cwd: string): ClaudeSession | null =>
  sessions.find((s) => s.cwd === cwd) ?? null;
