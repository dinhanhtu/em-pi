// What the steward is told about a pane: the same reads the pane view makes, gathered in one place.

import { paneContext } from "./pane-context.ts";
import { paneGits } from "./pane-git.ts";
import { sessionFileCached } from "./prompts.ts";
import { getScreen, resolve } from "./screen.ts";
import { exportMarkdown, whole } from "./transcript-export.ts";
import { parseLine, readPage } from "./transcript.ts";
import type { Facts } from "./steward.ts";

const SCREEN_LINES = 70;
const SCREEN_CHARS = 5000;
const CONVERSATION_BYTES = 4000;

/** The end of a saved session as plain Markdown, a few thousand characters: what the agent was doing. */
export const conversationTail = async (file: string, project: string): Promise<string> =>
  (await exportMarkdown((before) => readPage(file, before, 40, whole(parseLine)), "", project, CONVERSATION_BYTES)).text;

export type Gathered = { ok: true; facts: Facts } | { ok: false; status: number; error: string };

export async function gatherFacts(paneId: string): Promise<Gathered> {
  const s = await getScreen(paneId, SCREEN_LINES);
  if (!s.ok) return s;
  if (!s.agent) return { ok: false, status: 403, error: "This pane is not running an agent." };
  const r = await resolve(paneId);
  if ("ok" in r) return r;
  const ctx = await paneContext(r.pane, r.target, s.agent);
  const git = paneGits().of(r.pane.cwd);
  const file = r.target ? sessionFileCached(paneId) : null;
  const conversation = file ? await conversationTail(file, s.project) : null;
  const since = s.agentStatus === "working" ? (s.runStart ?? s.since) : s.since;
  return {
    ok: true,
    facts: {
      name: s.name ?? s.project,
      agent: s.agent,
      status: s.agentStatus,
      forMs: since === null ? null : Math.max(0, Date.now() - since),
      model: ctx?.model ?? null,
      context: ctx ? { percent: ctx.window ? Math.min(100, (ctx.tokens / ctx.window) * 100) : null, tokens: ctx.tokens } : null,
      git: git ? { branch: git.branch, changed: git.changed, ahead: git.ahead, behind: git.behind } : null,
      conversation: conversation || null,
      screen: s.lines.slice(-SCREEN_CHARS),
    },
  };
}
