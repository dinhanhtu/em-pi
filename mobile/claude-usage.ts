// Per-request usage for Claude Code, from the assistant lines of each session file.
// Claude Code writes one line per content block with the same message id, so a request
// is the last line seen for its id; resumed sessions copy earlier lines, so ids are
// deduplicated across files too. Cost comes from the session's own cost-state line.

import { childId, spawners, subagentFiles } from "./claude-subagents.ts";
import { readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { claudeDir, sessionCost } from "./claude-sessions.ts";
import type { UsageRow } from "./token-stats.ts";
import { type SessionUsage, topModel } from "./usage-shape.ts";

interface Seen extends UsageRow {
  key: string;
}

type Usage = { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number };
type AssistantLine = { type?: string; timestamp?: string; cwd?: string; message?: { id?: string; model?: string; usage?: Usage } };

/** One assistant line to a request, or null for lines without usage and synthetic messages. */
export function parseUsageLine(line: string): Seen | null {
  if (!line.includes('"usage"') || !line.includes('"type":"assistant"')) return null;
  try {
    const o = JSON.parse(line) as AssistantLine;
    const u = o.message?.usage;
    const key = o.message?.id;
    const ts = o.timestamp ? Date.parse(o.timestamp) : NaN;
    if (o.type !== "assistant" || !u || !key || !Number.isFinite(ts) || o.message?.model === "<synthetic>") return null;
    return {
      key,
      ts,
      model: o.message?.model ?? "unknown",
      project: o.cwd ? basename(o.cwd) : "claude",
      input: u.input_tokens ?? 0,
      output: u.output_tokens ?? 0,
      cacheRead: u.cache_read_input_tokens ?? 0,
      cacheWrite: u.cache_creation_input_tokens ?? 0,
    };
  } catch {
    return null;
  }
}

// What a request weighs in its session's bill: output costs about 5x input, cache reads a tenth, cache writes 1.25x.
const weight = (r: UsageRow): number => r.input + r.output * 5 + r.cacheRead * 0.1 + (r.cacheWrite ?? 0) * 1.25;

/** Spreads a session's cost over its requests by weight, so ranges and charts can split it by time. */
export function spreadCost(rows: Seen[], total: number): void {
  const sum = rows.reduce((n, r) => n + weight(r), 0);
  if (total <= 0 || sum <= 0) return;
  for (const r of rows) r.cost = (total * weight(r)) / sum;
}

const cache = new Map<string, { sig: string; rows: Seen[] }>();

async function readFile(file: string): Promise<Seen[]> {
  const st = statSync(file);
  const sig = `${st.mtimeMs}:${st.size}`;
  const hit = cache.get(file);
  if (hit?.sig === sig) return hit.rows;
  const byId = new Map<string, Seen>();
  const text = await Bun.file(file).text();
  for (const line of text.split("\n")) {
    const r = parseUsageLine(line);
    const prev = r && byId.get(r.key);
    if (r && (!prev || r.output >= prev.output)) byId.set(r.key, r);
  }
  const rows = [...byId.values()];
  spreadCost(rows, sessionCost(text));
  cache.set(file, { sig, rows });
  return rows;
}

export async function readClaudeUsage(root = claudeDir()): Promise<UsageRow[]> {
  const projects = join(root, "projects");
  const byId = new Map<string, Seen>();
  let dirs: string[];
  try {
    dirs = readdirSync(projects);
  } catch {
    return [];
  }
  for (const dir of dirs) {
    let names: string[];
    try {
      names = readdirSync(join(projects, dir));
    } catch {
      continue;
    }
    for (const name of names) {
      if (!name.endsWith(".jsonl")) continue;
      for (const r of await readFile(join(projects, dir, name))) {
        const prev = byId.get(r.key);
        if (!prev || r.output > prev.output) byId.set(r.key, r);
      }
    }
  }
  return [...byId.values()].map(({ key: _, ...row }) => row);
}

const sum = (rows: UsageRow[]): { input: number; output: number; tokens: number } => ({
  input: rows.reduce((n, r) => n + r.input, 0),
  output: rows.reduce((n, r) => n + r.output, 0),
  tokens: rows.reduce((n, r) => n + r.input + r.output + r.cacheRead + (r.cacheWrite ?? 0), 0),
});

/** Usage of each session file, keyed by session id; a sub-agent's counts what it spawned too. */
export async function claudeUsage(root = claudeDir()): Promise<Map<string, SessionUsage>> {
  const totals = new Map<string, SessionUsage>();
  const add = (id: string, u: { input: number; output: number; tokens: number }, model?: string, cost?: number): void => {
    const t = totals.get(id) ?? { tokens: 0, input: 0, output: 0 };
    totals.set(id, {
      tokens: t.tokens + u.tokens,
      input: t.input + u.input,
      output: t.output + u.output,
      ...(t.model ?? model ? { model: t.model ?? model } : {}),
      ...(cost !== undefined || t.cost !== undefined ? { cost: (t.cost ?? 0) + (cost ?? 0), costEst: true } : {}),
    });
  };
  const projects = join(root, "projects");
  let dirs: string[] = [];
  try {
    dirs = readdirSync(projects);
  } catch {}
  for (const dir of dirs) {
    let names: string[] = [];
    try {
      names = readdirSync(join(projects, dir));
    } catch {}
    for (const name of names) {
      if (!name.endsWith(".jsonl")) continue;
      const id = name.slice(0, -6);
      const rows = await readFile(join(projects, dir, name));
      add(id, sum(rows), topModel(rows.map((r) => r.model)));
      // A session's total includes its sub-agents, each of which is also listed with what it and its own sub-agents used.
      const agents = subagentFiles(join(projects, dir, name), id);
      const by = spawners(agents);
      const subs = await Promise.all(agents.map(async (a) => ({ a, rows: await readFile(a.file) })));
      // Only the session records a cost, and it covers its sub-agents too, so each sub-agent gets its share by weight.
      const recorded = rows.reduce((n, r) => n + (r.cost ?? 0), 0);
      const everything = rows.reduce((n, r) => n + weight(r), 0) + subs.reduce((n, s) => n + s.rows.reduce((m, r) => m + weight(r), 0), 0);
      for (const { a, rows: subRows } of subs) {
        const own = sum(subRows);
        add(id, own);
        const share = recorded > 0 && everything > 0 ? (recorded * subRows.reduce((n, r) => n + weight(r), 0)) / everything : undefined;
        const seen = new Set<string>();
        for (let at: string | undefined = a.agentId; at && !seen.has(at); at = by.get(at)) {
          seen.add(at);
          add(childId(id, at), own, at === a.agentId ? topModel(subRows.map((r) => r.model)) : undefined, share);
        }
      }
    }
  }
  return totals;
}

/** Tokens (input, output and cached) in each session file, keyed by session id. */
export async function claudeTokenTotals(root = claudeDir()): Promise<Map<string, number>> {
  return new Map([...(await claudeUsage(root))].map(([id, u]) => [id, u.tokens]));
}
