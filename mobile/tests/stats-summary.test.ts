import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildSummary, isSource } from "../stats-summary.ts";

const root = mkdtempSync(join(tmpdir(), "summary-"));
const saved = { CLAUDE_DIR: process.env.CLAUDE_DIR, AGY_DIR: process.env.AGY_DIR, OMP_STATS_DB: process.env.OMP_STATS_DB };
beforeAll(() => {
  process.env.OMP_STATS_DB = join(root, "none.db"); // the test must neither read nor sync the real omp database
  process.env.CLAUDE_DIR = root;
  process.env.AGY_DIR = join(root, "agy");
  mkdirSync(join(root, "projects", "p"), { recursive: true });
  const line = (id: string, out: number) => JSON.stringify({ type: "assistant", timestamp: new Date().toISOString(), cwd: "/x/p", message: { id, model: "m", usage: { input_tokens: 1, output_tokens: out, cache_read_input_tokens: 10, cache_creation_input_tokens: 0 } } });
  writeFileSync(join(root, "projects", "p", "11111111-1111-4111-8111-111111111111.jsonl"), [line("a", 5), line("b", 6), JSON.stringify({ type: "cost-state", totalCostUSD: 3 })].join("\n"));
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
