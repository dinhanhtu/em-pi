// An agent that `em routine` starts (`omp -p`) has nobody to ask, so a command dcg wants confirmed is blocked, and the agent
// goes on or gives up. The engine gives each such step a session id (`EM_STEP_SESSION`); this leaves a note under that id of
// what was blocked, so the phone can show "needs your OK" and the session can be resumed to answer it.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** How a block for want of someone to ask starts; guard-dcg.ts writes it and em-safety.ts looks for it. */
export const NOBODY_TO_ASK = "Blocked by dcg (nobody to ask)";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const KEEP = 10;

export interface Blocked {
  at: string;
  command: string;
  reason: string;
}

/** Where the engine keeps its state (`EM_ROUTINES_STATE`, else `$XDG_STATE_HOME/em/routines`, else `~/.local/state/em/routines`). */
export function routinesStateDir(env: Record<string, string | undefined> = process.env): string {
  return env.EM_ROUTINES_STATE ?? join(env.XDG_STATE_HOME ?? join(homedir(), ".local", "state"), "em", "routines");
}

/** Notes the command a routine's agent was not allowed to run. Does nothing outside a routine step. Never throws. */
export function recordBlocked(command: string, reason: string, env: Record<string, string | undefined> = process.env): void {
  const session = env.EM_STEP_SESSION;
  if (!session || !UUID_RE.test(session)) return;
  try {
    const dir = join(routinesStateDir(env), "needs-you");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const file = join(dir, `${session}.json`);
    let list: Blocked[] = [];
    try {
      list = JSON.parse(readFileSync(file, "utf8")) as Blocked[];
    } catch {
      // the first block of this session
    }
    list.push({ at: new Date().toISOString(), command: command.slice(0, 2000), reason: reason.slice(0, 1000) });
    writeFileSync(file, JSON.stringify(list.slice(-KEEP)), { mode: 0o600 });
  } catch {
    // a note that cannot be written must not change what the agent is told
  }
}

// omp loads every file in this directory as an extension and refuses one without a factory; this module is only a library for em-safety.ts.
export default function guardUnattended(): void {}
