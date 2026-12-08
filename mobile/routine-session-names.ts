// A session a routine started carries its routine's name in front of its title, so a Sessions list shows which sessions are the
// routine's and which are yours. The link comes from the routine runs' own files (the session id each step was given: omp's and
// Claude Code's session id is that id) and, for agy, which picks its own conversation id, from the ledger `.em/agent.sh` keeps.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { routinesStateDir } from "./gates.ts";
import { ledgerPath } from "./routine-usage.ts";
import { UUID_RE } from "./sessions.ts";

const TTL_MS = 30_000;
let cached: { at: number; key: string; map: Map<string, string> } | null = null;

/** Session id (an agent's own) -> the routine that started it. */
export function routineSessions(dir = routinesStateDir(), ledger = ledgerPath(), now = Date.now()): Map<string, string> {
  const key = `${dir}\n${ledger}`;
  if (cached && cached.key === key && now - cached.at < TTL_MS) return cached.map;
  const map = new Map<string, string>();
  try {
    for (const routine of readdirSync(join(dir, "runs"))) {
      for (const f of readdirSync(join(dir, "runs", routine))) {
        if (!f.endsWith(".json")) continue;
        try {
          const o = JSON.parse(readFileSync(join(dir, "runs", routine, f), "utf8")) as { steps?: Record<string, { session?: unknown }> };
          for (const s of Object.values(o.steps ?? {})) if (typeof s.session === "string" && UUID_RE.test(s.session)) map.set(s.session, routine);
        } catch {
          // a run file the engine is rewriting
        }
      }
    }
  } catch {
    // no routines run here
  }
  try {
    for (const line of readFileSync(ledger, "utf8").split("\n")) {
      try {
        const e = JSON.parse(line) as { session?: unknown; conversation?: unknown };
        const routine = typeof e.session === "string" ? map.get(e.session) : undefined;
        if (routine && typeof e.conversation === "string") map.set(e.conversation, routine);
      } catch {
        // a half-written last line
      }
    }
  } catch {
    // no ledger yet
  }
  cached = { at: now, key, map };
  return map;
}

/** `[routine] title` for a routine's session; the row unchanged for any other. */
export function withRoutineName<T extends object>(row: T, map: Map<string, string> = routineSessions()): T {
  const { id, title } = row as { id?: unknown; title?: unknown };
  const routine = typeof id === "string" ? map.get(id) : undefined;
  return routine && typeof title === "string" && !title.startsWith(`[${routine}]`) ? { ...row, title: `[${routine}] ${title}`, routine } : row;
}
