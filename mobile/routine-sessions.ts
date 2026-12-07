// The agent sessions one routine run started: each command step the engine gave a session id (`session` in the run file, passed to
// `omp --session-id`), kept when omp left a session file by that id. Read on demand, with what the agent was not allowed to run
// without a person to ask (extensions/guard-unattended.ts leaves that note), so the card can offer to open or resume the session.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { routinesStateDir } from "./gates.ts";
import { type PaneContext, contextOfFile } from "./pane-context.ts";
import { NAME_RE } from "./routine-runs.ts";
import { UUID_RE, allFiles, readHeader, sessionsDir } from "./sessions.ts";

const KEY_RE = /^[A-Za-z0-9._@#:-]{1,80}$/;
const MAX = 40;

export interface RunSession {
  /** The steps that ran in it, in order ("fix#0/implement"; "implement, report, commit" when a routine shares one session between steps). */
  step: string;
  /** The status of the last of those steps. */
  status: string;
  id: string;
  title: string;
  /** How full the session's context is after its last reply; null before one, or just after a compaction. */
  context: PaneContext | null;
  /** The last command an unattended agent was refused for want of someone to ask, if any. */
  needsYou: string | null;
}

const filePart = (s: string): string => s.replace(/[^A-Za-z0-9\-_@.]/g, "_");

function lastBlocked(id: string, dir: string): string | null {
  try {
    const list = JSON.parse(readFileSync(join(dir, "needs-you", `${id}.json`), "utf8")) as { command?: unknown }[];
    const c = list.at(-1)?.command;
    return typeof c === "string" ? c.slice(0, 400) : null;
  } catch {
    return null;
  }
}

/** Sessions of the run's steps in the order the steps began; null when there is no such run. */
export async function runSessions(routine: string, key: string, dir = routinesStateDir(), sessions = sessionsDir(), now = Date.now()): Promise<RunSession[] | null> {
  if (!NAME_RE.test(routine) || !KEY_RE.test(key)) return null;
  let steps: [string, Record<string, unknown>][];
  try {
    const o = JSON.parse(readFileSync(join(dir, "runs", routine, `${filePart(key)}.json`), "utf8")) as { steps?: Record<string, Record<string, unknown>> };
    steps = Object.entries(o.steps ?? {}).sort(([a, x], [b, y]) => String(x.started ?? "~").localeCompare(String(y.started ?? "~")) || a.localeCompare(b));
  } catch {
    return null;
  }
  const wanted = steps.filter(([, s]) => typeof s.session === "string" && UUID_RE.test(s.session)).slice(0, MAX);
  if (wanted.length === 0) return [];
  const files = allFiles(sessions);
  const out: RunSession[] = [];
  for (const [path, s] of wanted) {
    const id = s.session as string;
    const again = out.find((o) => o.id === id);
    // `session: project` gives every step one session: a card per step would read as many conversations.
    if (again) {
      again.step = `${again.step}, ${path}`.slice(0, 200);
      again.status = String(s.status ?? "");
      continue;
    }
    const file = files.find((f) => f.file.endsWith(`_${id}.jsonl`));
    if (!file) continue;
    const info = await readHeader(file);
    out.push({ step: path.slice(0, 80), status: String(s.status ?? ""), id, title: info && info.title !== "(untitled)" ? info.title : `(untitled) ${id.slice(0, 8)}`, context: contextOfFile(file.file, "omp", now), needsYou: lastBlocked(id, dir) });
  }
  return out;
}
