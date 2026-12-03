import { afterAll, describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildReport, isRange, sinceMs } from "../stats.ts";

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
