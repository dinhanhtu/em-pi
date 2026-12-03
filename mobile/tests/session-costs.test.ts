import { afterAll, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { costOfSession, sessionCosts } from "../session-costs.ts";

const dir = mkdtempSync(join(tmpdir(), "costs-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const file = join(dir, "stats.db");
const db = new Database(file);
db.run("CREATE TABLE messages (session_file TEXT, cost_total REAL)");
const S = "/s/-Develop-em/2026-12-03T01-00_aaa";
for (const [f, c] of [[`${S}.jsonl`, 1.5], [`${S}.jsonl`, 0.5], [`${S}/Sub1.jsonl`, 2], [`${S}/deep/Sub2.jsonl`, 0.25], ["/s/-Develop-em/2026-12-03T02-00_bbb.jsonl", 7]] as const) db.run("INSERT INTO messages VALUES (?, ?)", [f, c]);
db.close();

test("a session's cost includes its sub-agents and nothing from neighbouring sessions", () => {
  const costs = sessionCosts(file, 1);
  expect(costOfSession(costs, `${S}.jsonl`)).toBeCloseTo(4.25);
  expect(costOfSession(costs, "/s/-Develop-em/2026-12-03T02-00_bbb.jsonl")).toBe(7);
  expect(costOfSession(costs, "/s/-Develop-em/2026-12-03T03-00_ccc.jsonl")).toBe(0);
});

test("a missing stats database gives no costs instead of an error", () => {
  expect(sessionCosts(join(dir, "none.db"), 1_000_000).size).toBe(0);
});
