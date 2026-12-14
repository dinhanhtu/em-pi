// How full an agent's context is: the prompt size of its last reply, read from the end of the pane's session log, against the
// model's window. omp's window comes from its own model catalogue; Claude Code's depends on plan and variant and is not in its
// log, so a Claude pane reports tokens only.

import { Database } from "bun:sqlite";
import { closeSync, existsSync, fstatSync, openSync, readFileSync, readSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { agyDir, transcriptPath } from "./agy-sessions.ts";
import { claudeSessForCwd, findClaudeSession, listClaudeSessions } from "./claude-sessions.ts";
import type { OmpTarget } from "./detect.ts";
import { modelKey } from "./model-rates.ts";
import { sessionForPane } from "./pane-session.ts";
import { agentCwdForPane } from "./proctree.ts";
import type { PaneInfo } from "./panes.ts";

export interface PaneContext {
  /** Prompt tokens of the last reply (uncached + cache read + cache written). */
  tokens: number;
  /** The model's window, when known. */
  window: number | null;
  model: string | null;
  /** Who serves that model (omp's provider id, e.g. alibaba-token-plan); null where the log does not say (Claude Code). */
  provider: string | null;
  /** What the last reply itself used: fresh input, output, and cache read + written. */
  last: LastUsage;
}

export interface LastUsage {
  input: number;
  output: number;
  cache: number;
}

const TAIL_BYTES = 1024 * 1024;

/** The last `bytes` of a file as text; the first line, usually cut, is dropped. */
export function readTail(file: string, bytes = TAIL_BYTES): string {
  const fd = openSync(file, "r");
  try {
    const size = fstatSync(fd).size;
    const from = Math.max(0, size - bytes);
    const buf = Buffer.alloc(size - from);
    readSync(fd, buf, 0, buf.length, from);
    const text = buf.toString("utf8");
    return from > 0 ? text.slice(text.indexOf("\n") + 1) : text;
  } finally {
    closeSync(fd);
  }
}

const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/**
 * The prompt size and model of the last assistant reply in `tail` (JSONL), or null when there is none or the context was
 * compacted after it (the next reply has not measured the new size yet).
 */
export function contextIn(tail: string, agent: "omp" | "claude"): { tokens: number; model: string | null; provider: string | null; last: LastUsage } | null {
  const lines = tail.split("\n");
  let current: string | null = null;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!;
    // Prefilter on text, so the long tool-result lines are never parsed.
    const marker = line.includes('"compaction"') || line.includes("compact_boundary");
    const switched = line.startsWith('{"type":"model_change"');
    if (!marker && !switched && !line.includes('"usage"')) continue;
    let o: { type?: string; subtype?: string; isSidechain?: boolean; message?: { role?: string; model?: string; provider?: string; usage?: Record<string, unknown> } };
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    if (o.type === "compaction" || o.subtype === "compact_boundary") return null;
    if (switched) {
      // Scanning backwards: the first switch met is the newest, so it names the model the pane runs now, before its next reply.
      const m = (o as { model?: unknown }).model;
      if (typeof m === "string" && m && current === null) current = m;
      continue;
    }
    const u = o.message?.usage;
    if (o.message?.role !== "assistant" || !u || o.isSidechain) continue;
    const last: LastUsage = agent === "omp"
      ? { input: num(u.input), output: num(u.output), cache: num(u.cacheRead) + num(u.cacheWrite) }
      : { input: num(u.input_tokens), output: num(u.output_tokens), cache: num(u.cache_read_input_tokens) + num(u.cache_creation_input_tokens) };
    const tokens = last.input + last.cache;
    if (tokens > 0) {
      // A switch is logged as "provider/model"; a reply names its provider on its own.
      const provider = current !== null ? (current.includes("/") ? current.slice(0, current.indexOf("/")) : null) : (o.message.provider ?? null);
      return { tokens, model: current ?? o.message.model ?? null, provider, last };
    }
  }
  return null;
}

const CATALOGUE_TTL_MS = 10 * 60_000;
// One entry per catalogue file: a test with its own file must not be served the answer read for omp's.
const windows = new Map<string, { at: number; byModel: Map<string, number> }>();

/** Context windows by model, from omp's cached model catalogue; empty when omp has none. */
export function contextWindows(db = join(process.env.HOME ?? homedir(), ".omp", "agent", "models.db"), now = Date.now()): Map<string, number> {
  const hit = windows.get(db);
  if (hit && now >= hit.at && now - hit.at < CATALOGUE_TTL_MS) return hit.byModel; // a clock that went backwards re-reads
  const byModel = new Map<string, number>();
  if (existsSync(db)) {
    let conn: Database | null = null;
    try {
      conn = new Database(db, { readonly: true });
      for (const row of conn.query("SELECT models FROM model_cache").all() as { models: string }[]) {
        for (const m of JSON.parse(row.models) as { id?: string; contextWindow?: number }[]) {
          if (m.id && num(m.contextWindow) > 0) byModel.set(modelKey(m.id), Math.max(byModel.get(modelKey(m.id)) ?? 0, m.contextWindow!));
        }
      }
    } catch {
      // A catalogue that cannot be read means no percentage, not an error.
    } finally {
      conn?.close();
    }
  }
  windows.set(db, { at: now, byModel });
  return byModel;
}

const fileMemo = new Map<string, { at: number; value: PaneContext | null }>();
const MEMO_MS = 10_000;

/** Context fill from a session log, read at most every 10 s per file however often the pane list polls. */
export function contextOfFile(file: string, agent: "omp" | "claude", now = Date.now()): PaneContext | null {
  const key = `${agent}:${file}`;
  const hit = fileMemo.get(key);
  if (hit && now - hit.at < MEMO_MS) return hit.value;
  let value: PaneContext | null = null;
  try {
    const found = contextIn(readTail(file), agent);
    if (found) value = { tokens: found.tokens, window: agent === "omp" && found.model ? (contextWindows().get(modelKey(found.model)) ?? null) : null, model: found.model, provider: found.provider, last: found.last };
  } catch {
    value = null; // a log that cannot be read (gone, rotated) has no context to show
  }
  fileMemo.set(key, { at: now, value });
  return value;
}

// --- agy -------------------------------------------------------------------
// agy keeps its context accounting in memory, but its statusLine hook can be pointed at a recorder
// (~/.local/bin/agy-context-recorder) that appends one line per render to a ledger. That ledger is the
// primary signal; the transcript fallback below needs no recorder installed.

/** A ledger line older than this belongs to a session that has stopped rendering; its fill is not the pane's. */
export const LEDGER_FRESH_MS = 120_000;

/** Where the agy statusLine recorder appends its per-render lines (same shape as routine-usage's ledgerPath). */
export const agyContextPath = (): string => process.env.EM_AGY_CONTEXT ?? join(homedir(), ".cache", "em-pi", "agy-context.jsonl");

interface AgyLedgerLine {
  ts?: number;
  workspace?: string;
  model?: string | null;
  window?: number | null;
  total_input?: number;
  total_output?: number;
}

/**
 * The newest ledger line for `workspace`, if it is fresh: agy's own view of its context fill.
 * Read at most every MEMO_MS per ledger+workspace, like the session-log reads above.
 */
export function agyContextForWorkspace(workspace: string, now = Date.now()): PaneContext | null {
  const path = agyContextPath();
  const key = `agy:${path}:${workspace}`;
  const hit = fileMemo.get(key);
  if (hit && now - hit.at < MEMO_MS) return hit.value;
  let value: PaneContext | null = null;
  try {
    const lines = readTail(path).split("\n");
    for (let i = lines.length - 1; i >= 0; i--) {
      const line = lines[i]!.trim();
      if (!line) continue;
      let o: AgyLedgerLine;
      try {
        o = JSON.parse(line);
      } catch {
        continue; // a malformed line is skipped, not fatal
      }
      if (typeof o !== "object" || o === null || o.workspace !== workspace) continue;
      if (typeof o.ts !== "number" || o.ts < now - LEDGER_FRESH_MS) break; // newest match decides; appends are ordered
      const input = num(o.total_input);
      const output = num(o.total_output);
      value = {
        tokens: input + output,
        window: num(o.window) > 0 ? num(o.window) : 1_048_576, // Gemini's window when the payload has none
        model: o.model ?? null,
        provider: null,
        last: { input, output, cache: 0 },
      };
      break;
    }
  } catch {
    value = null; // no ledger file (recorder not installed) simply means nothing to show
  }
  fileMemo.set(key, { at: now, value });
  return value;
}

/**
 * Fallback with no DB and no recorder: the last PLANNER_RESPONSE of the conversation this workspace opened last
 * (cache/last_conversations.json is a flat workspace -> uuid map). presence/<uuid>.lock must exist to prove a
 * session ran for it; note that agy never removes that lock, so it is stale-by-design — an existence check only,
 * never a liveness signal. Freshness then rides on MEMO_MS like every other read here.
 */
export function transcriptFill(workspace: string): PaneContext | null {
  const root = agyDir();
  try {
    const map = JSON.parse(readFileSync(join(root, "cache", "last_conversations.json"), "utf8")) as Record<string, unknown>;
    const id = map[workspace];
    if (typeof id !== "string" || !existsSync(join(root, "presence", `${id}.lock`))) return null;
    const lines = readTail(transcriptPath(root, id)).split("\n");
    for (let i = lines.length - 1; i >= 0; i--) {
      let o: { type?: string; model?: unknown; input_tokens?: number; output_tokens?: number; cache_read_tokens?: number };
      try {
        o = JSON.parse(lines[i]!);
      } catch {
        continue;
      }
      if (o?.type !== "PLANNER_RESPONSE") continue;
      const input = num(o.input_tokens);
      const cache = num(o.cache_read_tokens);
      const tokens = input + cache;
      if (tokens <= 0) return null;
      return { tokens, window: 1_048_576, model: typeof o.model === "string" ? o.model : null, provider: null, last: { input, output: num(o.output_tokens), cache } };
    }
    return null;
  } catch {
    return null; // no agy dir, no map, no transcript
  }
}

async function logFor(pane: PaneInfo, target: OmpTarget | undefined, agent: "omp" | "claude"): Promise<string | null> {
  if (agent === "omp") return target ? ((await sessionForPane(pane, target))?.file ?? null) : null;
  const s = claudeSessForCwd(listClaudeSessions(200), await agentCwdForPane(pane, "claude"));
  return s ? (findClaudeSession(s.id)?.file ?? null) : null;
}

/** The pane's context fill, or null for an agent without one here, no session yet, or a just-compacted context. */
export async function paneContext(pane: PaneInfo, target: OmpTarget | undefined, agent: string, now = Date.now()): Promise<PaneContext | null> {
  if (agent === "agy") {
    try {
      const cwd = await agentCwdForPane(pane, "agy");
      return cwd ? (agyContextForWorkspace(cwd, now) ?? transcriptFill(cwd)) : null;
    } catch {
      return null;
    }
  }
  if (agent !== "omp" && agent !== "claude") return null;
  try {
    const file = await logFor(pane, target, agent);
    return file ? contextOfFile(file, agent, now) : null;
  } catch {
    return null;
  }
}
