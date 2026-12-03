// Total tokens per agy conversation, sub-agents included. agy is quota-based and records
// no price, so tokens (input, output and cached) are the only honest per-session figure.

import { Database } from "bun:sqlite";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { agyDir } from "./agy-sessions.ts";
import { readAgyUsage, type AgyUsageRow } from "./agy-usage.ts";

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

export const agyOwnTokens = (root = agyDir()): Map<string, number> => ownTokens(readAgyUsage(root));

export function agyTokenTotals(root = agyDir()): Map<string, number> {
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
  return totalTokens(readAgyUsage(root), parentOf);
}
