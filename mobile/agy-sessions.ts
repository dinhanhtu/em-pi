// agy (Gemini Antigravity CLI) conversation listing and lookup.
// DB: ~/.gemini/antigravity-cli/conversation_summaries.db (read-only SQLite, WAL).
// Transcripts: brain/<id>/.system_generated/logs/transcript.jsonl.

import { Database } from "bun:sqlite";
import { existsSync, statSync } from "node:fs";
import { readlinkSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { listProcesses, ProcessTree } from "./proctree.ts";
import { UUID_RE } from "./sessions.ts";
import type { PaneInfo } from "./tmux.ts";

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
    title: row.title.replace(/[\uE000-\uF8FF\u{F0000}-\u{10FFFF}]/gu, "").trim() || "(untitled)",
    updated: new Date(row.last_modified_time.replace(" ", "T")).getTime(),
    size: st?.size ?? 0,
    agent: "agy",
  };
}

/** List non-sub-agent conversations that have a transcript file, newest first. */
export function listAgySessions(limit = 60, root = agyDir()): AgySession[] {
  const dbPath = join(root, "conversation_summaries.db");
  if (!existsSync(dbPath)) return [];
  let db: Database | null = null;
  try {
    db = new Database(dbPath, { readonly: true });
    const rows = db
      .query<DbRow, [number]>(
        `SELECT conversation_id, title, last_modified_time, workspace_uris, parent_conversation_id
         FROM conversation_summaries
         WHERE parent_conversation_id = ''
         ORDER BY last_modified_time DESC LIMIT ?`,
      )
      .all(Math.min(Math.max(limit, 1), 200));
    return rows
      .filter((r) => UUID_RE.test(r.conversation_id) && existsSync(transcriptPath(root, r.conversation_id)))
      .map((r) => rowToSession(r, root));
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
          `SELECT conversation_id, title, last_modified_time, workspace_uris, parent_conversation_id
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

/** Working directory of the agy process under this pane, else the pane's cwd. */
export async function agyCwdForPane(pane: PaneInfo): Promise<string> {
  const processes = await listProcesses();
  const tree = new ProcessTree(processes);
  const agyProc = processes.find((p) => p.comm === "agy" && tree.isAncestor(pane.pid, p.pid));
  if (agyProc) {
    try {
      return readlinkSync(`/proc/${agyProc.pid}/cwd`);
    } catch {}
  }
  return pane.cwd;
}
