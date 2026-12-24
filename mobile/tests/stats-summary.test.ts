import { afterAll, beforeAll, expect, test } from "bun:test";
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildSummary, isSource, reportFor } from "../stats-summary.ts";

const root = mkdtempSync(join(tmpdir(), "summary-"));
const session = join(root, "projects", "p", "11111111-1111-4111-8111-111111111111.jsonl");
const line = (id: string, out: number) => JSON.stringify({ type: "assistant", timestamp: new Date().toISOString(), cwd: "/x/p", message: { id, model: "m", usage: { input_tokens: 1, output_tokens: out, cache_read_input_tokens: 10, cache_creation_input_tokens: 0 } } });
const TTL = 31_000; // a hair over the served report's lifetime, to make every aged poll ask for a rescan
const saved = { CLAUDE_DIR: process.env.CLAUDE_DIR, AGY_DIR: process.env.AGY_DIR, OMP_STATS_DB: process.env.OMP_STATS_DB };
beforeAll(() => {
  process.env.OMP_STATS_DB = join(root, "none.db"); // the test must neither read nor sync the real omp database
  process.env.CLAUDE_DIR = root;
  process.env.AGY_DIR = join(root, "agy");
  mkdirSync(join(root, "projects", "p"), { recursive: true });
  writeFileSync(session, [line("a", 5), line("b", 6), JSON.stringify({ type: "cost-state", totalCostUSD: 3 })].join("\n"));
});
afterAll(() => {
  for (const [k, v] of Object.entries(saved)) if (v === undefined) delete process.env[k]; else process.env[k] = v;
  rmSync(root, { recursive: true, force: true });
});

test("one entry per agent: agy has no price, Claude carries its recorded cost, a missing agent is flagged unavailable", async () => {
  const agents = await buildSummary("all");
  expect(agents.map((a) => a.source)).toEqual(["omp", "agy", "claude"]);
  const claude = agents.find((a) => a.source === "claude")!;
  expect(claude).toMatchObject({ available: true, requests: 2, cost: 3, tokens: 1 + 5 + 10 + 1 + 6 + 10 });
  expect(agents.find((a) => a.source === "agy")).toMatchObject({ available: true, requests: 0, cost: null });
  expect(agents.find((a) => a.source === "omp")).toMatchObject({ available: false, requests: 0, cost: null });
});

test("source names are checked, not trusted", () => {
  expect(isSource("claude")).toBe(true);
  expect(isSource("alibaba")).toBe(true);
  expect(isSource("../etc")).toBe(false);
  expect(isSource(undefined)).toBe(false);
});
// A worker thread's reply is the completion signal and cannot be awaited as a promise, so these
// tests poll the served report, with a cap only to fail loudly (as routine-spend.test.ts does).
test("the first caller waits for its pass, and the answer is served from cache until it ages", async () => {
  const first = await reportFor("claude", "today");
  expect(first?.overall.requests).toBe(2);
  appendFileSync(session, "\n" + line("c", 7) + "\n"); // the fixture ends without a newline; a bare append would glue itself to the cost-state line
  expect(await reportFor("claude", "today")).toBe(first); // within half a minute: the cached report, no rescan asked for
  expect(await reportFor("claude", "today", Date.now() + TTL)).toBe(first); // the age is noticed and a pass runs, yet the last report is served as-is
  for (let t = 0; (await reportFor("claude", "today", Date.now() + TTL))?.overall.requests === 2 && t < 5000; t += 100) await Bun.sleep(100);
  expect((await reportFor("claude", "today"))?.overall.requests).toBe(3);
});

test("omp with no stats database is reported unavailable without a pass", async () => {
  expect(await reportFor("omp", "7d")).toBeNull();
  expect(await reportFor("alibaba", "7d")).toBeNull();
});
