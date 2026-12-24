import { afterAll, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sessionTotals, totalsOfSession } from "../session-totals.ts";
import { readTotals } from "../session-totals-scan.ts";

const dir = mkdtempSync(join(tmpdir(), "costs-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const file = join(dir, "stats.db");
const db = new Database(file);
db.run("CREATE TABLE messages (session_file TEXT, model TEXT, cost_total REAL, input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER)");
const S = "/s/-Develop-em/2026-12-03T01-00_aaa";
for (const [f, c, m] of [[`${S}.jsonl`, 1.5, "a/opus"], [`${S}.jsonl`, 0.5, "a/opus"], [`${S}.jsonl`, 0.5, "a/haiku"], [`${S}/Sub1.jsonl`, 2, "a/haiku"], [`${S}/deep/Sub2.jsonl`, 0.25, "a/sonnet"], ["/s/-Develop-em/2026-12-03T02-00_bbb.jsonl", 7, "a/opus"]] as const) db.run("INSERT INTO messages VALUES (?, ?, ?, 10, 20, 300, 40)", [f, m, c]);
db.close();

test("a session's totals include its sub-agents and nothing from neighbouring sessions", () => {
  const totals = readTotals(file);
  const main = totalsOfSession(totals, `${S}.jsonl`);
  expect(main.cost).toBeCloseTo(4.75);
  expect(main).toMatchObject({ tokens: 5 * 370, input: 50, output: 100 }); // three main messages, two sub-agent messages
  expect(totalsOfSession(totals, "/s/-Develop-em/2026-12-03T02-00_bbb.jsonl")).toEqual({ cost: 7, tokens: 370, input: 10, output: 20, model: "a/opus" });
  expect(totalsOfSession(totals, "/s/-Develop-em/2026-12-03T03-00_ccc.jsonl")).toEqual({ cost: 0, tokens: 0, input: 0, output: 0 });
});

test("a session names the model most of its own messages used, not its sub-agents'", () => {
  const totals = readTotals(file);
  expect(totalsOfSession(totals, `${S}.jsonl`).model).toBe("a/opus");
  expect(totalsOfSession(totals, `${S}/Sub1.jsonl`).model).toBe("a/haiku");
  expect(totalsOfSession(totals, `${S}/deep/Sub2.jsonl`)).toMatchObject({ model: "a/sonnet", tokens: 370, input: 10, output: 20 });
});

test("a stats database from before omp recorded models still gives totals", () => {
  const old = join(dir, "old.db");
  const o = new Database(old);
  o.run("CREATE TABLE messages (session_file TEXT, cost_total REAL, input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER)");
  o.run("INSERT INTO messages VALUES ('/s/p/x.jsonl', 1, 10, 20, 300, 40)");
  o.close();
  expect(totalsOfSession(readTotals(old), "/s/p/x.jsonl")).toEqual({ cost: 1, tokens: 370, input: 10, output: 20 });
});

test("a missing stats database gives no totals instead of an error", () => {
  expect(readTotals(join(dir, "none.db")).size).toBe(0);
});

test("a session names the provider of its model, so the phone can single out the Alibaba Token Plan", () => {
  const f = join(dir, "prov.db");
  const p = new Database(f);
  p.run("CREATE TABLE messages (session_file TEXT, model TEXT, provider TEXT, cost_total REAL, input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER)");
  for (const [file, model, provider] of [["/s/p/a.jsonl", "qwen3.8-max", "alibaba-token-plan"], ["/s/p/a.jsonl", "qwen3.8-max", "alibaba-token-plan"], ["/s/p/b.jsonl", "sonnet", "anthropic"]] as const) p.run("INSERT INTO messages VALUES (?, ?, ?, 0, 1, 1, 0, 0)", [file, model, provider]);
  p.close();
  const totals = readTotals(f);
  expect(totalsOfSession(totals, "/s/p/a.jsonl")).toMatchObject({ model: "qwen3.8-max", provider: "alibaba-token-plan" });
  expect(totalsOfSession(totals, "/s/p/b.jsonl").provider).toBe("anthropic");
});

test("sessionTotals answers at once, on a scan thread, and fills in as soon as it finishes", async () => {
  expect(sessionTotals(file, 1).size).toBe(0); // a scan has just been asked for; this caller does not wait for it
  for (let t = 0; sessionTotals(file, 2).size === 0 && t < 5000; t += 100) await Bun.sleep(100);
  expect(totalsOfSession(sessionTotals(file, 3), `${S}.jsonl`).cost).toBeCloseTo(4.75);
});
