import { afterAll, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sessionTotals, totalsOfSession } from "../session-totals.ts";

const dir = mkdtempSync(join(tmpdir(), "costs-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const file = join(dir, "stats.db");
const db = new Database(file);
db.run("CREATE TABLE messages (session_file TEXT, cost_total REAL, input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER)");
const S = "/s/-Develop-em/2026-12-03T01-00_aaa";
for (const [f, c] of [[`${S}.jsonl`, 1.5], [`${S}.jsonl`, 0.5], [`${S}/Sub1.jsonl`, 2], [`${S}/deep/Sub2.jsonl`, 0.25], ["/s/-Develop-em/2026-12-03T02-00_bbb.jsonl", 7]] as const) db.run("INSERT INTO messages VALUES (?, ?, 10, 20, 300, 40)", [f, c]);
db.close();

test("a session's totals include its sub-agents and nothing from neighbouring sessions", () => {
  const totals = sessionTotals(file, 1);
  const main = totalsOfSession(totals, `${S}.jsonl`);
  expect(main.cost).toBeCloseTo(4.25);
  expect(main.tokens).toBe(4 * 370); // two main messages, two sub-agent messages
  expect(totalsOfSession(totals, "/s/-Develop-em/2026-12-03T02-00_bbb.jsonl")).toEqual({ cost: 7, tokens: 370 });
  expect(totalsOfSession(totals, "/s/-Develop-em/2026-12-03T03-00_ccc.jsonl")).toEqual({ cost: 0, tokens: 0 });
});

test("a missing stats database gives no totals instead of an error", () => {
  expect(sessionTotals(join(dir, "none.db"), 1_000_000).size).toBe(0);
});
