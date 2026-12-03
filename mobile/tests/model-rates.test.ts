import { Database } from "bun:sqlite";
import { afterAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { modelKey, modelRates, requestCost } from "../model-rates.ts";

const dir = mkdtempSync(join(tmpdir(), "rates-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const file = join(dir, "stats.db");
const db = new Database(file);
db.run("CREATE TABLE messages (model TEXT, input_tokens INT, output_tokens INT, cache_read_tokens INT, cost_input REAL, cost_output REAL, cost_cache_read REAL)");
// $3 / $15 / $0.30 per million, spread over two spellings of one model; a free local model; a model never priced.
db.run("INSERT INTO messages VALUES ('claude-sonnet-4-6', 1000000, 100000, 2000000, 3, 1.5, 0.6)");
db.run("INSERT INTO messages VALUES ('global.anthropic.claude-sonnet-4-6', 1000000, 100000, 0, 3, 1.5, 0)");
db.run("INSERT INTO messages VALUES ('mac-gw-qwen-7b', 1000, 1000, 0, 0, 0, 0)");
db.run("INSERT INTO messages VALUES ('gemini-3.1-pro', 1000000, 1000000, 0, 2, 12, 0)");
db.close();

test("one model has one key however it is spelled", () => {
  for (const m of ["Claude Sonnet 4.6 (Thinking)", "global.anthropic.claude-sonnet-4-6-v1", "claude-sonnet-4-6", "anthropic/claude-sonnet-4.6"]) expect(modelKey(m)).toBe("claude-sonnet-4-6");
  expect(modelKey("Gemini 3.1 Pro (High)")).toBe("gemini-3-1-pro");
});

test("rates are what omp paid per token; free and never-priced models have none", () => {
  const rates = modelRates(file, 1);
  expect(rates.get("claude-sonnet-4-6")).toEqual({ input: 3e-6, output: 15e-6, cacheRead: 0.3e-6 });
  expect(rates.get("gemini-3-1-pro")!.cacheRead).toBeCloseTo(0.2e-6); // no cache rate seen: a tenth of input
  expect(rates.has("mac-gw-qwen-7b")).toBe(false);
});

test("a request costs its tokens at its model's rate, and nothing is guessed for an unknown model", () => {
  const rates = modelRates(file, 1);
  expect(requestCost(rates, "Claude Sonnet 4.6 (Thinking)", { input: 1_000_000, output: 100_000, cacheRead: 1_000_000 })).toBeCloseTo(3 + 1.5 + 0.3);
  expect(requestCost(rates, "Gemini 4 Hydrogen (High)", { input: 1, output: 1, cacheRead: 1 })).toBeUndefined();
});

test("a missing or foreign stats database gives no rates", () => {
  expect(modelRates(join(dir, "none.db"), 10_000_000).size).toBe(0);
});
