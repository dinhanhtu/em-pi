// A routine step run by Claude Code or agy has a session too. Claude Code keeps the id the engine gave the step; agy picks its own
// conversation id, which the routine script writes to the usage ledger next to that id (routine-session-names.ts reads the same line).

import { readFileSync } from "node:fs";
import { findAgyConversation } from "./agy-sessions.ts";
import { findClaudeSession } from "./claude-sessions.ts";
import { ledgerPath } from "./routine-usage.ts";

export interface OtherSession {
  id: string;
  agent: "claude" | "agy";
  title: string;
}

function agyConversation(stepSession: string, ledger: string): string | null {
  let found: string | null = null;
  try {
    for (const line of readFileSync(ledger, "utf8").split("\n")) {
      try {
        const e = JSON.parse(line) as { session?: unknown; conversation?: unknown };
        if (e.session === stepSession && typeof e.conversation === "string") found = e.conversation;
      } catch {
        // a half-written last line
      }
    }
  } catch {
    // no ledger yet
  }
  return found;
}

/** The Claude Code or agy session a step's session id stands for; null when neither agent left one. */
export function otherSession(stepSession: string, ledger = ledgerPath()): OtherSession | null {
  const claude = findClaudeSession(stepSession);
  if (claude) return { id: claude.id, agent: "claude", title: claude.title };
  const conversation = agyConversation(stepSession, ledger);
  const agy = conversation ? findAgyConversation(conversation) : null;
  return agy ? { id: agy.id, agent: "agy", title: agy.title } : null;
}
