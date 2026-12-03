// Total tokens per agy conversation, sub-agents included. agy is quota-based and records
// no price, so tokens (input, output and cached) are the only honest per-session figure.

import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { agyDir } from "./agy-sessions.ts";
import { readAgyUsage, type AgyUsageRow } from "./agy-usage.ts";
import { type SessionUsage, topModel } from "./usage-shape.ts";

/** Pure: each conversation's tokens plus those of every conversation below it. */
export function totalTokens(rows: AgyUsageRow[], parentOf: Map<string, string>): Map<string, number> {
  const totals = new Map<string, number>();
  for (const r of rows) {
    const tokens = r.input + r.output + r.cacheRead;
    // Walk up the parent chain; the guard stops a corrupt cycle.
    const seen = new Set<string>();
    for (let id: string | undefined = r.conversation; id && !seen.has(id); id = parentOf.get(id)) {
      seen.add(id);
      totals.set(id, (totals.get(id) ?? 0) + tokens);
    }
  }
  return totals;
}

/** Pure: each conversation's own tokens, sub-agents left out. */
export function ownTokens(rows: AgyUsageRow[]): Map<string, number> {
  const own = new Map<string, number>();
  for (const r of rows) own.set(r.conversation, (own.get(r.conversation) ?? 0) + r.input + r.output + r.cacheRead);
  return own;
}

/** Pure: tokens (input and output split out) of each conversation and everything below it, with the model each ran on itself. */
export function usageTotals(rows: AgyUsageRow[], parentOf: Map<string, string>): Map<string, SessionUsage> {
  const totals = new Map<string, SessionUsage>();
  const own = new Map<string, string[]>();
  for (const r of rows) {
    own.set(r.conversation, [...(own.get(r.conversation) ?? []), r.model]);
    const seen = new Set<string>();
    for (let id: string | undefined = r.conversation; id && !seen.has(id); id = parentOf.get(id)) {
      seen.add(id);
      const t = totals.get(id) ?? { tokens: 0, input: 0, output: 0 };
      totals.set(id, { tokens: t.tokens + r.input + r.output + r.cacheRead, input: t.input + r.input, output: t.output + r.output });
    }
  }
  for (const [id, models] of own) {
    const model = topModel(models);
    if (model) totals.set(id, { ...totals.get(id)!, model });
  }
  return totals;
}

export const agyOwnTokens = (root = agyDir()): Map<string, number> => ownTokens(readAgyUsage(root));

/** The conversation each sub-agent conversation was spawned by. */
function parentLinks(root: string): Map<string, string> {
  const parentOf = new Map<string, string>();
  const file = join(root, "conversation_summaries.db");
  if (existsSync(file)) {
    const db = new Database(file, { readonly: true });
    try {
      for (const r of db.query<{ id: string; parent: string }, []>("SELECT conversation_id AS id, parent_conversation_id AS parent FROM conversation_summaries WHERE parent_conversation_id != ''").all()) parentOf.set(r.id, r.parent);
    } catch {
      // No parent links: sub-agents then count only toward themselves.
    } finally {
      db.close();
    }
  }
  return parentOf;
}

export const agyTokenTotals = (root = agyDir()): Map<string, number> => totalTokens(readAgyUsage(root), parentLinks(root));
export const agyUsage = (root = agyDir()): Map<string, SessionUsage> => usageTotals(readAgyUsage(root), parentLinks(root));
