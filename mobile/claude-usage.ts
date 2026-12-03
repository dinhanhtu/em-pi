// Per-request usage for Claude Code, from the assistant lines of each session file.
// Claude Code writes one line per content block with the same message id, so a request
// is the last line seen for its id; resumed sessions copy earlier lines, so ids are
// deduplicated across files too.

import { readdirSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { claudeDir } from "./claude-sessions.ts";
import type { UsageRow } from "./token-stats.ts";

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

const cache = new Map<string, { sig: string; rows: Seen[] }>();

async function readFile(file: string): Promise<Seen[]> {
  const st = statSync(file);
  const sig = `${st.mtimeMs}:${st.size}`;
  const hit = cache.get(file);
  if (hit?.sig === sig) return hit.rows;
  const byId = new Map<string, Seen>();
  for (const line of (await Bun.file(file).text()).split("\n")) {
    const r = parseUsageLine(line);
    const prev = r && byId.get(r.key);
    if (r && (!prev || r.output >= prev.output)) byId.set(r.key, r);
  }
  const rows = [...byId.values()];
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
