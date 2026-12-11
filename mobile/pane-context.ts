// How full an agent's context is: the prompt size of its last reply, read from the end of the pane's session log, against the
// model's window. omp's window comes from its own model catalogue; Claude Code's depends on plan and variant and is not in its
// log, so a Claude pane reports tokens only.

import { Database } from "bun:sqlite";
import { closeSync, existsSync, fstatSync, openSync, readSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { claudeSessForCwd, findClaudeSession, listClaudeSessions } from "./claude-sessions.ts";
import type { OmpTarget } from "./detect.ts";
import { modelKey } from "./model-rates.ts";
import { sessionForPane } from "./pane-session.ts";
import { agentCwdForPane } from "./proctree.ts";
import type { PaneInfo } from "./tmux.ts";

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
let windows: { at: number; byModel: Map<string, number> } | null = null;

/** Context windows by model, from omp's cached model catalogue; empty when omp has none. */
export function contextWindows(db = join(process.env.HOME ?? homedir(), ".omp", "agent", "models.db"), now = Date.now()): Map<string, number> {
  if (windows && now - windows.at < CATALOGUE_TTL_MS) return windows.byModel;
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
  windows = { at: now, byModel };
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

async function logFor(pane: PaneInfo, target: OmpTarget | undefined, agent: "omp" | "claude"): Promise<string | null> {
  if (agent === "omp") return target ? ((await sessionForPane(pane, target))?.file ?? null) : null;
  const s = claudeSessForCwd(listClaudeSessions(200), await agentCwdForPane(pane, "claude"));
  return s ? (findClaudeSession(s.id)?.file ?? null) : null;
}

/** The pane's context fill, or null for an agent without one here (agy), no session yet, or a just-compacted context. */
export async function paneContext(pane: PaneInfo, target: OmpTarget | undefined, agent: string, now = Date.now()): Promise<PaneContext | null> {
  if (agent !== "omp" && agent !== "claude") return null;
  try {
    const file = await logFor(pane, target, agent);
    return file ? contextOfFile(file, agent, now) : null;
  } catch {
    return null;
  }
}
