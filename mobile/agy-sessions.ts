// agy (Gemini Antigravity CLI) conversation listing and lookup.
// DB: ~/.gemini/antigravity-cli/conversation_summaries.db (read-only SQLite, WAL).
// Transcripts: brain/<id>/.system_generated/logs/transcript.jsonl.

import { Database } from "bun:sqlite";
import { existsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { UUID_RE } from "./sessions.ts";

export const agyDir = (env: Record<string, string | undefined> = process.env): string =>
  env.AGY_DIR ?? join(homedir(), ".gemini", "antigravity-cli");

export interface AgySession {
  id: string;
  project: string;
  cwd: string;
  title: string;
  updated: number;
  size: number;
  agent: "agy";
  agentName?: string; // what a sub-agent was spawned as, e.g. "research"
  parent?: string; // id of the conversation that spawned it
  children?: AgySession[]; // sub-agent conversations, oldest first
}

export function transcriptPath(root: string, id: string): string {
  return join(root, "brain", id, ".system_generated", "logs", "transcript.jsonl");
}

type DbRow = {
  conversation_id: string;
  title: string;
  last_modified_time: string;
  workspace_uris: string;
  parent_conversation_id: string;
  agent_name: string;
  preview: string;
};

/** First workspace of a conversation row: its directory and short project name. */
export function workspaceOf(workspaceUris: string): { cwd: string; project: string } {
  try {
    const first = (JSON.parse(workspaceUris) as string[])[0] ?? "";
    const cwd = first.startsWith("file://") ? first.slice(7) : first;
    return { cwd, project: basename(cwd) || "agy" };
  } catch {
    return { cwd: "", project: "agy" };
  }
}

function rowToSession(row: DbRow, root: string): AgySession {
  const { cwd, project } = workspaceOf(row.workspace_uris);
  const tp = transcriptPath(root, row.conversation_id);
  const st = statSync(tp, { throwIfNoEntry: false });
  return {
    id: row.conversation_id,
    project,
    cwd,
    // Most conversations, and every sub-agent, have no title: the preview names what they were about.
    title: [row.title, row.preview].map((t) => t.replace(/[\uE000-\uF8FF\u{F0000}-\u{10FFFF}]/gu, "").trim()).find(Boolean) ?? "(untitled)",
    updated: new Date(row.last_modified_time.replace(" ", "T")).getTime(),
    size: st?.size ?? 0,
    agent: "agy",
    ...(row.agent_name ? { agentName: row.agent_name } : {}),
    ...(row.parent_conversation_id ? { parent: row.parent_conversation_id } : {}),
  };
}

const MAX_DEPTH = 4; // agy nests one level today; the guard stops a corrupt cycle

/** Pure: hang each session's sub-agents under it. Rows whose parent is missing are dropped. */
export function nestChildren(sessions: AgySession[], byParent: Map<string, AgySession[]>, depth = 0): AgySession[] {
  return sessions.map((s) => {
    const kids = depth < MAX_DEPTH ? byParent.get(s.id) : undefined;
    return kids?.length ? { ...s, children: nestChildren(kids, byParent, depth + 1) } : s;
  });
}

const readable = (root: string, r: DbRow) => UUID_RE.test(r.conversation_id) && existsSync(transcriptPath(root, r.conversation_id));

/** Every sub-agent conversation with a transcript, grouped by the conversation that spawned it, oldest first. */
function subAgentsByParent(db: Database, root: string): Map<string, AgySession[]> {
  const kids = db
    .query<DbRow, []>(
      `SELECT conversation_id, title, last_modified_time, workspace_uris, parent_conversation_id, agent_name, preview
       FROM conversation_summaries
       WHERE parent_conversation_id != ''
       ORDER BY last_modified_time ASC`,
    )
    .all();
  const byParent = new Map<string, AgySession[]>();
  for (const r of kids.filter((k) => readable(root, k))) byParent.set(r.parent_conversation_id, [...(byParent.get(r.parent_conversation_id) ?? []), rowToSession(r, root)]);
  return byParent;
}

/** The sub-agents of one conversation, nested as in the list. */
export function agyChildren(id: string, root = agyDir()): AgySession[] {
  const dbPath = join(root, "conversation_summaries.db");
  if (!existsSync(dbPath)) return [];
  let db: Database | null = null;
  try {
    db = new Database(dbPath, { readonly: true });
    const byParent = subAgentsByParent(db, root);
    return nestChildren(byParent.get(id) ?? [], byParent, 1);
  } catch {
    return [];
  } finally {
    db?.close();
  }
}

/** List top-level conversations that have a transcript file, newest first, each with its sub-agents nested. */
export function listAgySessions(limit = 60, root = agyDir()): AgySession[] {
  const dbPath = join(root, "conversation_summaries.db");
  if (!existsSync(dbPath)) return [];
  let db: Database | null = null;
  try {
    db = new Database(dbPath, { readonly: true });
    // The newest `limit` conversations, plus any older one that spawned sub-agents so those are never lost past the cut.
    const rows = db
      .query<DbRow, [number]>(
        `SELECT conversation_id, title, last_modified_time, workspace_uris, parent_conversation_id, agent_name, preview
         FROM conversation_summaries
         WHERE parent_conversation_id = ''
           AND (conversation_id IN (SELECT parent_conversation_id FROM conversation_summaries WHERE parent_conversation_id != '')
                OR conversation_id IN (SELECT conversation_id FROM conversation_summaries WHERE parent_conversation_id = ''
                                       ORDER BY last_modified_time DESC LIMIT ?))
         ORDER BY last_modified_time DESC`,
      )
      .all(Math.min(Math.max(limit, 1), 1000));
    const byParent = subAgentsByParent(db, root);
    return nestChildren(rows.filter((r) => readable(root, r)).map((r) => rowToSession(r, root)), byParent);
  } catch {
    return [];
  } finally {
    db?.close();
  }
}

/**
 * Find any conversation by id (including sub-agents) for transcript reads.
 * Security: UUID regex AND (exists in DB OR brain/<id> dir exists).
 */
export function findAgyConversation(id: string, root = agyDir()): AgySession | null {
  if (!UUID_RE.test(id)) return null;
  const dbPath = join(root, "conversation_summaries.db");
  if (existsSync(dbPath)) {
    let db: Database | null = null;
    try {
      db = new Database(dbPath, { readonly: true });
      const row = db
        .query<DbRow, [string]>(
          `SELECT conversation_id, title, last_modified_time, workspace_uris, parent_conversation_id, agent_name, preview
           FROM conversation_summaries WHERE conversation_id = ?`,
        )
        .get(id);
      if (row) return rowToSession(row, root);
    } catch {} finally {
      db?.close();
    }
  }
  // Fallback: brain dir exists even without DB row (edge case).
  if (existsSync(join(root, "brain", id))) {
    const tp = transcriptPath(root, id);
    const st = statSync(tp, { throwIfNoEntry: false });
    return { id, project: "agy", cwd: "", title: "(untitled)", updated: 0, size: st?.size ?? 0, agent: "agy" };
  }
  return null;
}

/** Pure: map cwd to the newest agy session with that workspace. Used directly in tests. */
export function agySessForCwd(sessions: AgySession[], cwd: string): AgySession | null {
  return sessions.find((s) => s.cwd === cwd) ?? null;
}
