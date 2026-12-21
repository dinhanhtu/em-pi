import { afterAll, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ALIBABA, buildReport, isRange, previousWindow, sinceMs } from "../stats.ts";

const dir = mkdtempSync(join(tmpdir(), "stats-"));
const file = join(dir, "stats.db");
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const NOW = new Date(2026, 11, 3, 12, 0, 0).getTime();
const DAY = 86_400_000;
const w = new Database(file);
w.run(`CREATE TABLE messages (id INTEGER PRIMARY KEY, folder TEXT, model TEXT, timestamp INTEGER, duration INTEGER, ttft INTEGER, stop_reason TEXT,
  input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER, cost_total REAL)`);
const ins = w.prepare("INSERT INTO messages (folder, model, timestamp, duration, ttft, stop_reason, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_total) VALUES (?,?,?,?,?,?,?,?,?,?,?)");
ins.run("-Develop-em", "sonnet", NOW - 1000, 2000, 500, "stop", 10, 100, 890, 0, 1.5);
ins.run("-Develop-em", "sonnet", NOW - 2000, 1000, 300, "error", 0, 0, 0, 0, 0);
ins.run("-Develop-koufu-v1", "haiku", NOW - 3 * DAY, 4000, 700, "toolUse", 100, 400, 0, 50, 0.25);
ins.run("-Develop-old", "sonnet", NOW - 90 * DAY, 1000, 200, "stop", 5, 5, 0, 0, 9);
w.close();

describe("buildReport", () => {
  test("today only counts rows since local midnight and splits errors out", () => {
    const r = buildReport("today", file, NOW);
    expect(r.overall.requests).toBe(2);
    expect(r.overall.errors).toBe(1);
    expect(r.overall.cost).toBeCloseTo(1.5);
    expect(r.overall.cacheRate).toBeCloseTo(0.989, 2);
    expect(r.asOf).toBe(NOW - 1000);
    expect(r.series).toHaveLength(1);
  });
  test("7d includes the 3 day old row, excludes the 90 day old one; models sort by cost", () => {
    const r = buildReport("7d", file, NOW);
    expect(r.overall.requests).toBe(3);
    expect(r.byModel.map((g) => g.name)).toEqual(["sonnet", "haiku"]);
    expect(r.byFolder.map((g) => g.name)).toEqual(["-Develop-em", "-Develop-koufu-v1"]);
  });
  test("all includes everything and speed ignores rows without output", () => {
    const r = buildReport("all", file, NOW);
    expect(r.overall.requests).toBe(4);
    expect(r.overall.cost).toBeCloseTo(10.75);
    expect(r.overall.tokensPerSecond).toBeGreaterThan(0);
  });
  test("empty window yields zeros, not nulls", () => {
    const r = buildReport("today", file, NOW + 400 * DAY);
    expect(r.overall).toMatchObject({ requests: 0, errors: 0, cost: 0, cacheRate: 0 });
    expect(r.series).toEqual([]);
  });
});

describe("range helpers", () => {
  test("isRange only accepts known ranges", () => {
    expect(["today", "7d", "30d", "all"].every(isRange)).toBe(true);
    expect(isRange("1y")).toBe(false);
    expect(isRange(null)).toBe(false);
  });
  test("sinceMs for today is local midnight", () => {
    expect(sinceMs("today", NOW)).toBe(new Date(2026, 11, 3).getTime());
  });
});

describe("buildReport for one provider", () => {
  const f = join(dir, "providers.db");
  const d = new Database(f);
  d.run(`CREATE TABLE messages (id INTEGER PRIMARY KEY, folder TEXT, model TEXT, provider TEXT, timestamp INTEGER, duration INTEGER, ttft INTEGER, stop_reason TEXT,
    input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER, cost_total REAL)`);
  const put = d.prepare("INSERT INTO messages (folder, model, provider, timestamp, duration, ttft, stop_reason, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_total) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
  put.run("-Develop-em", "sonnet", "anthropic", NOW - 1000, 1000, 100, "stop", 10, 10, 0, 0, 2);
  put.run("-Develop-em", "qwen3.8-max", "alibaba-token-plan", NOW - 2000, 1000, 100, "stop", 100, 50, 850, 0, 0);
  put.run("-Develop-em-pi", "deepseek-v4.1-flash", "alibaba-token-plan", NOW - 3000, 1000, 100, "stop", 1, 1, 0, 0, 0);
  d.close();

  test("only that provider's rows count, and the report says it is Alibaba's", () => {
    const r = buildReport("all", f, NOW, ALIBABA);
    expect(r.source).toBe("alibaba");
    expect(r.overall.requests).toBe(2);
    expect(r.overall.cost).toBe(0);
    expect(r.byModel.map((g) => g.name)).toEqual(["qwen3.8-max", "deepseek-v4.1-flash"]);
    expect(r.byFolder.map((g) => g.name)).toEqual(["-Develop-em", "-Develop-em-pi"]);
  });
  test("without a provider every row counts, Alibaba's included", () => {
    const r = buildReport("all", f, NOW);
    expect(r.source).toBe("omp");
    expect(r.overall.requests).toBe(3);
  });
});

describe("previous period", () => {
  test("today is held against the same hours of yesterday, not all of yesterday", () => {
    const f = join(dir, "prev.db");
    const d = new Database(f);
    d.run("CREATE TABLE messages (id INTEGER PRIMARY KEY, folder TEXT, model TEXT, timestamp INTEGER, duration INTEGER, ttft INTEGER, stop_reason TEXT, input_tokens INTEGER, output_tokens INTEGER, cache_read_tokens INTEGER, cache_write_tokens INTEGER, cost_total REAL)");
    const add = d.prepare("INSERT INTO messages (folder, model, timestamp, stop_reason, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_total) VALUES ('f','m',?,'stop',10,10,0,0,?)");
    add.run(NOW - DAY - 1000, 2); // yesterday before this hour
    add.run(NOW - DAY + 3600_000, 40); // yesterday later than now is: not yet comparable
    add.run(NOW - 1000, 3);
    d.close();
    const r = buildReport("today", f, NOW);
    expect(r.previous).toEqual({ requests: 1, cost: 2, tokens: 20 });
    expect(r.overall.cost).toBe(3);
  });
  test("7d compares with the 7 days before and all has nothing to compare", () => {
    expect(previousWindow("7d", NOW)).toEqual([NOW - 14 * DAY, NOW - 7 * DAY]);
    expect(buildReport("7d", file, NOW).previous).toEqual({ requests: 0, cost: 0, tokens: 0 });
    expect(buildReport("all", file, NOW).previous).toBeNull();
  });
});
