import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { breakdownKey, breakdownLines, breakdownPath, spark, startBreakdown } from "../tui/breakdown.ts";
import { renderApp } from "../tui/render.ts";
import type { StatsReport } from "../web/src/types.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const NOW = 1_800_000_000_000;
const group = (name: string, cost: number, requests = 10) => ({ name, requests, errors: 0, input: 1000, output: 500, cacheRead: 9000, cacheWrite: 0, cost });

const report = (over: Partial<StatsReport> = {}): StatsReport => ({
  source: "omp",
  range: "7d",
  asOf: NOW - 60_000,
  overall: { requests: 120, errors: 2, input: 10_000, output: 5000, cacheRead: 90_000, cacheWrite: 0, cost: 12.5, cacheRate: 0.9, avgTtftMs: null, tokensPerSecond: 41.2 },
  byModel: [group("claude-opus", 10), group("qwen4-max", 1)],
  byFolder: [group("-Develop-em-pi", 9), group("-Develop-koufu-v1", 2)],
  series: [{ label: "Dec 26", requests: 3, cost: 1, tokens: 100 }, { label: "Dec 27", requests: 9, cost: 4, tokens: 400 }],
  previous: { requests: 100, cost: 10, tokens: 90_000 },
  ...over,
});

describe("the models-and-projects screen", () => {
  test("totals, the peak day, each row's share of the whole and what the rows leave out", () => {
    const out = breakdownLines({ ...startBreakdown("omp", "7d"), report: report() }, 80, NOW).map(plain).join("\n");
    expect(out).toContain("120 requests, 2 errors");
    expect(out).toContain("$12.50 est. cost");
    expect(out).toContain("41 tok/s");
    expect(out).toContain("+25% vs the 7 days before");
    expect(out).toContain("peak $4.00 on Dec 27");
    expect(out).toMatch(/claude-opus\s+\$10\.00 80%/);
    expect(out).toMatch(/em-pi\s+\$9\.00 72%/);
    expect(out).toContain("$1.50 12% in everything else");
    expect(out).toContain("newest request 1m ago");
  });

  test("agy is ranked by tokens, as the phone does, and shows no price", () => {
    const out = breakdownLines({ ...startBreakdown("agy", "7d"), report: report({ source: "agy", previous: null }) }, 80, NOW).map(plain).join("\n");
    expect(out).not.toContain("est. cost");
    expect(out).toMatch(/claude-opus\s+10\.5K 10%/);
    expect(out).toContain("84K 80% in everything else");
  });

  test("nothing read yet says so, and no line is wider than the screen", () => {
    expect(breakdownLines(startBreakdown("omp", "7d"), 80, NOW).map(plain).at(-1)).toBe("  Reading stats…");
    for (const l of breakdownLines({ ...startBreakdown("omp", "7d"), report: report() }, 40, NOW)) expect([...plain(l)].length).toBeLessThanOrEqual(40);
  });

  test("a long run of days is cut to the width, keeping each stretch's tallest day", () => {
    expect(spark([1, 2, 3, 4], 8)).toHaveLength(4);
    expect(spark([1, 9, 1, 1], 2)).toBe("█▁");
    expect(spark([0, 0], 2)).toBe("▁▁");
  });
});

describe("keys on the models-and-projects screen", () => {
  test("arrows change the agent and brackets the range, dropping the old figures; both ask to read again", () => {
    const s = { ...startBreakdown("omp", "7d"), report: report() };
    expect(breakdownKey(s, "right")).toBe("reload");
    expect(s.source).toBe("agy");
    expect(s.report).toBeNull();
    expect(breakdownKey(s, "left")).toBe("reload");
    expect(breakdownKey(s, "left")).toBe("reload");
    expect(s.source).toBe("alibaba");
    expect(breakdownKey(s, "]")).toBe("reload");
    expect(s.range).toBe("30d");
    expect(breakdownPath(s)).toBe("/api/stats?range=30d&source=alibaba");
  });

  test("q goes back; j scrolls from the line shown", () => {
    const s = startBreakdown("omp", "7d");
    expect(breakdownKey(s, "q")).toBe("back");
    s.at = 3;
    expect(breakdownKey(s, "j")).toBeNull();
    expect(s.from).toBe(4);
  });
});

describe("Stats in the text client opens the breakdown", () => {
  const agents = [
    { source: "omp", available: true, requests: 5, cost: 1, tokens: 10, asOf: null },
    { source: "claude", available: true, requests: 50, cost: 2, tokens: 10, asOf: null },
  ];
  const appOver = (seen: string[]) => {
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      seen.push(path);
      if (path.startsWith("/api/stats?")) return report({ source: path.includes("source=claude") ? "claude" : "omp" });
      return ({ "/api/panes": [], "/api/gates": { gates: [] }, "/api/routines": { runs: [] }, "/api/stats/summary": { agents } } as Record<string, unknown>)[path.split("?")[0]!] ?? { ok: true };
    }) as typeof api.get;
    return new App(api, () => ({ w: 80, h: 30 }), () => {});
  };

  test("b opens on the busiest agent, ] reads the next range, q returns", async () => {
    const seen: string[] = [];
    const app = appOver(seen);
    app.tab = "stats";
    app.key("r");
    await Bun.sleep(20);
    expect(renderApp(app).map(plain).join("\n")).toContain("b models and projects");
    app.key("b");
    await Bun.sleep(20);
    expect(seen).toContain("/api/stats?range=7d&source=claude");
    expect(renderApp(app).map(plain).join("\n")).toContain("By model");
    app.key("]");
    await Bun.sleep(20);
    expect(seen).toContain("/api/stats?range=30d&source=claude");
    app.key("q");
    await Bun.sleep(5);
    expect(renderApp(app).map(plain).join("\n")).not.toContain("By model");
  });

  test("b does nothing on the other tabs", async () => {
    const seen: string[] = [];
    const app = appOver(seen);
    app.tab = "panes";
    app.key("b");
    await Bun.sleep(5);
    expect(seen.some((p) => p.startsWith("/api/stats?"))).toBe(false);
  });
});
