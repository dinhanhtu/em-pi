/**
 * em-mobile-notify — tells the mobile dashboard (mobile/server.ts) when an
 * omp run finishes, so it can push a notification to the owner's phone.
 *
 * Fire-and-forget: a dashboard that is down or unreachable never affects the
 * agent. Subagents are skipped (only the main agent's run counts). The pane
 * id comes from $TMUX_PANE, which an omp nested in an nvim :terminal inherits
 * from the pane that hosts nvim.
 *
 * Config: MOBILE_DASHBOARD_URL (default http://127.0.0.1:4790) and the token
 * from MOBILE_DASHBOARD_TOKEN or ~/.config/em-pi/mobile-token.
 */
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";

export function loadToken(env: Record<string, string | undefined> = process.env, dir = join(homedir(), ".config", "em-pi")): string | null {
  const fromEnv = env.MOBILE_DASHBOARD_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  try {
    return readFileSync(join(dir, "mobile-token"), "utf8").trim() || null;
  } catch {
    return null;
  }
}

interface MessageLike {
  role?: string;
  content?: unknown;
}

/** First non-empty line of the last assistant text, or "". */
export function lastAnswerLine(messages: readonly MessageLike[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m?.role !== "assistant") continue;
    const parts = Array.isArray(m.content) ? m.content : [];
    const text = parts
      .map((p) => (p && typeof p === "object" && (p as { type?: string }).type === "text" ? String((p as { text?: unknown }).text ?? "") : ""))
      .join("\n");
    const line = text.split("\n").map((l) => l.trim()).find(Boolean);
    if (line) return line;
  }
  return "";
}

/** A routine's headless step: em tells it the routine's name. The routine's own push says when it is done, so each step finishing adds noise only. */
export const isRoutineStep = (env: Record<string, string | undefined> = process.env): boolean => !!env.EM_ROUTINE;

export default function (pi: ExtensionAPI) {
  const base = process.env.MOBILE_DASHBOARD_URL ?? "http://127.0.0.1:4790";

  pi.on("agent_end", async (event, ctx) => {
    const token = loadToken();
    if (!token) return; // the dashboard refuses unauthenticated finish events anyway
    if ((ctx as { agent?: { kind?: string } }).agent?.kind === "sub") return;
    if (isRoutineStep()) return;
    try {
      await fetch(`${base}/api/notify`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({
          paneId: process.env.TMUX_PANE ?? null,
          agent: "omp",
          project: basename(ctx.cwd),
          summary: lastAnswerLine(event.messages as readonly MessageLike[]),
        }),
        signal: AbortSignal.timeout(3000),
      });
    } catch {
      // dashboard not running: nothing to notify
    }
  });
}
