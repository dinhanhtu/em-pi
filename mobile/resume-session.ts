// Continue a past session from the phone: a new tmux window in the session's own folder, with the agent started on
// that session. Like the Open agent button, it starts with full permissions. The window is left unselected.

import { statSync } from "node:fs";
import { basename } from "node:path";
import { findAgyConversation } from "./agy-sessions.ts";
import { findClaudeSession } from "./claude-sessions.ts";
import { quote } from "./lifecycle.ts";
import { openWindow, type Opened } from "./projects.ts";
import { findSessionFile, readHeader } from "./sessions.ts";
import { sendLiteralLine } from "./panes.ts";

export type Agent = "omp" | "agy" | "claude";
export interface Located {
  agent: Agent;
  cwd: string;
  command: string;
}

/** What to type to start `agent` on a session: omp by the session's file, the others by id. */
export function resumeCommand(agent: Agent, id: string, file?: string): string {
  if (agent === "omp") return `omp --approval-mode=yolo --resume ${quote(file ?? id)}`;
  return agent === "claude" ? `claude --dangerously-skip-permissions --resume ${quote(id)}` : `agy --dangerously-skip-permissions --conversation ${quote(id)}`;
}

/** The agent, folder and start command of a known session (omp, Claude Code or agy), or null. */
export async function locate(id: string): Promise<Located | null> {
  const file = findSessionFile(id);
  if (file) {
    const cwd = (await readHeader({ file, mtime: 0, size: 0 }))?.cwd;
    return cwd ? { agent: "omp", cwd, command: resumeCommand("omp", id, file) } : null;
  }
  const claude = findClaudeSession(id);
  if (claude) return { agent: "claude", cwd: claude.cwd, command: resumeCommand("claude", id) };
  const agy = findAgyConversation(id);
  return agy ? { agent: "agy", cwd: agy.cwd, command: resumeCommand("agy", id) } : null;
}

const isDir = (p: string): boolean => statSync(p, { throwIfNoEntry: false })?.isDirectory() ?? false;

export type Resumed = { ok: true; paneId: string; agent: Agent; cwd: string } | { ok: false; error: string; status: number };

export async function resumeSession(id: string, session: string | null): Promise<Resumed> {
  const found = await locate(id);
  if (!found) return { ok: false, error: "Session not found.", status: 404 };
  if (!found.cwd || !isDir(found.cwd)) return { ok: false, error: `Its folder is gone: ${found.cwd || "unknown"}.`, status: 409 };
  const opened: Opened = await openWindow(found.cwd, basename(found.cwd), session);
  if (!opened.ok) return opened;
  await sendLiteralLine(opened.paneId, found.command);
  return { ok: true, paneId: opened.paneId, agent: found.agent, cwd: found.cwd };
}
