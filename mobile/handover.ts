// Carry a session over to another agent: a new tmux window in the session's folder, running omp or agy, whose first message
// points at a file holding the newest part of the conversation. Neither agent can read the other's session format, so the
// brief is the exported Markdown; the agent reads it, says what it understood and carries on from the last request. The old
// session is left as it is, so the phone can hand it back the same way.

import { chmodSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { quote } from "./lifecycle.ts";
import { openWindow } from "./projects.ts";
import { locate, type Agent } from "./resume-session.ts";
import { exportSession } from "./session-export.ts";
import { sendLiteralLine } from "./panes.ts";

export type HandoverTo = "omp" | "agy";
export const isHandoverTo = (v: unknown): v is HandoverTo => v === "omp" || v === "agy";

export const HANDOVER_DIR = join(homedir(), ".cache", "em-pi", "handovers");
const BRIEF_BYTES = 60_000;
const KEEP = 30;

/** The first message of the new agent: one line, so it types into a prompt as is. */
export const handoverPrompt = (from: Agent, file: string): string =>
  `Take over this work from a ${from} session. Read ${file} first: it holds the newest part of that conversation. Say in two lines what you understood, then carry on from the last request in it.`;

/** What to type to start `to` with the brief. agy is not given `--add-dir` for the brief folder: it would record that folder as the conversation's workspace, and the session would be filed under it, not the project. */
export function handoverCommand(to: HandoverTo, file: string, from: Agent): string {
  const prompt = quote(handoverPrompt(from, file));
  return to === "omp" ? `omp --approval-mode=yolo ${prompt}` : `agy --dangerously-skip-permissions -i ${prompt}`;
}

/** The brief's text: where it came from and what to read it as, then the conversation. */
export const briefText = (from: Agent, id: string, cwd: string, conversation: string, at = new Date()): string =>
  `# Handover from ${from}\n\nSession ${id} in ${cwd}, handed over ${at.toISOString().slice(0, 16).replace("T", " ")} UTC.\nThe last "You" message below is the request to carry on from; the last reply may be unfinished. Check the folder's real state (git status) before relying on what the conversation says it did.\n\n---\n\n${conversation}\n`;

function prune(dir: string): void {
  const files = readdirSync(dir).map((n) => ({ n, at: statSync(join(dir, n)).mtimeMs })).sort((a, b) => b.at - a.at);
  for (const f of files.slice(KEEP)) rmSync(join(dir, f.n), { force: true });
}

export type HandedOver = { ok: true; paneId: string; agent: HandoverTo; from: Agent; cwd: string; file: string } | { ok: false; error: string; status: number };

export async function handOver(id: string, to: HandoverTo, session: string | null, dir = HANDOVER_DIR): Promise<HandedOver> {
  const found = await locate(id);
  if (!found) return { ok: false, error: "Session not found.", status: 404 };
  if (found.agent === to) return { ok: false, error: `This is already an ${to} session: use Resume.`, status: 400 };
  if (!found.cwd || !statSync(found.cwd, { throwIfNoEntry: false })?.isDirectory()) return { ok: false, error: `Its folder is gone: ${found.cwd || "unknown"}.`, status: 409 };
  const res = await exportSession(id, new URL(`http://x/?export=md&max=${BRIEF_BYTES}`));
  const out = (await res?.json().catch(() => null)) as { text?: string } | null;
  if (!out?.text) return { ok: false, error: "Could not read that session.", status: 502 };
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const file = join(dir, `${found.agent}-${id.slice(0, 8)}-${to}-${Date.now()}.md`);
  writeFileSync(file, briefText(found.agent, id, found.cwd, out.text), { mode: 0o600 });
  chmodSync(file, 0o600);
  prune(dir);
  const opened = await openWindow(found.cwd, `${basename(found.cwd)}-${to}`, session);
  if (!opened.ok) return opened;
  await sendLiteralLine(opened.paneId, handoverCommand(to, file, found.agent));
  return { ok: true, paneId: opened.paneId, agent: to, from: found.agent, cwd: found.cwd, file };
}
