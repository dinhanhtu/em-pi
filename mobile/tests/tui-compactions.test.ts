import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { compactionLines, compactionsKey, gapLabel, kindSub, startCompactions, type CompactionSummary } from "../tui/compactions.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const NOW = 1_800_000_000_000;

const summary = (over: Partial<CompactionSummary> = {}): CompactionSummary => ({
  days: 30,
  total: 3,
  kinds: [
    { agent: "omp", kind: "auto", count: 2, freedPct: 62, noGain: 1, medianGapMin: 45, freed: 180_000 },
    { agent: "agy", kind: "inferred", count: 1, freedPct: 30, noGain: 0, medianGapMin: null, freed: 40_000 },
  ],
  recent: [{ ts: NOW - 3_600_000, agent: "omp", kind: "auto", project: "em-pi", before: 200_000, after: 20_000, gapMin: 300 }],
  ...over,
});

describe("the compaction report lines", () => {
  test("gaps read in minutes below two hours and in hours from there", () => {
    expect(gapLabel(45)).toBe("45 min");
    expect(gapLabel(119)).toBe("119 min");
    expect(gapLabel(300)).toBe("5 h");
  });

  test("a kind says how much it freed, how soon the room filled again and how many freed nothing; a missing gap is left out", () => {
    expect(kindSub(summary().kinds[0]!)).toBe("2 compactions, 180K tokens freed · the next one came 45 min later (median) · 1 freed nothing");
    expect(kindSub(summary().kinds[1]!)).toBe("1 compaction, 40K tokens freed");
  });

  test("kinds, the latest ones with their gap, and the note that agy is inferred", () => {
    const out = compactionLines(startCompactions(summary()), 80, NOW).map(plain).join("\n");
    expect(out).toMatch(/omp · auto\s+62%/);
    expect(out).toMatch(/em-pi\s+200K → 20K/);
    expect(out).toContain("omp · auto · 1h ago · 5 h after the one before");
    expect(out).toContain("(inferred)");
  });

  test("nothing compacted, and nothing read yet, each say so", () => {
    expect(compactionLines(startCompactions(summary({ total: 0, kinds: [], recent: [] })), 80, NOW).map(plain)).toEqual(["  No compactions in the last 30 days."]);
    expect(compactionLines(startCompactions(null), 80, NOW).map(plain)).toEqual(["  Reading session logs…"]);
  });

  test("no line is wider than the screen", () => {
    for (const x of compactionLines(startCompactions(summary()), 40, NOW)) expect([...plain(x)].length).toBeLessThanOrEqual(40);
  });
});

describe("keys on the compaction screen", () => {
  test("q and Esc go back, r reads again, the rest scrolls from the line shown", () => {
    const s = startCompactions(summary());
    expect(compactionsKey(s, "q")).toBe("back");
    expect(compactionsKey(s, "esc")).toBe("back");
    expect(compactionsKey(s, "r")).toBe("reload");
    s.at = 4;
    compactionsKey(s, "j");
    expect(s.from).toBe(5);
    compactionsKey(s, "pgup");
    expect(s.from).toBe(0);
    compactionsKey(s, "G");
    expect(s.from).toBe(Number.MAX_SAFE_INTEGER);
  });
});

describe("Stats in the text client opens the report", () => {
  test("c on the Stats tab reads the log and shows it; q returns to the list", async () => {
    const seen: string[] = [];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      seen.push(path);
      if (path.startsWith("/api/compactions")) return { ok: true, summary: summary() };
      return ({ "/api/panes": [], "/api/gates": { gates: [] }, "/api/routines": { runs: [] }, "/api/stats/summary": { agents: [] } } as Record<string, unknown>)[path.split("?")[0]!] ?? { ok: true };
    }) as typeof api.get;
    const app = new App(api, () => ({ w: 80, h: 24 }), () => {});
    app.tab = "stats";
    expect(renderApp(app).map(plain).join("\n")).toContain("c compaction log");
    app.key("c");
    await Bun.sleep(20);
    expect(seen).toContain("/api/compactions?days=30");
    expect(renderApp(app).map(plain).join("\n")).toContain("Freed per compaction, last 30 days");
    app.key("q");
    await Bun.sleep(5);
    expect(renderApp(app).map(plain).join("\n")).not.toContain("Freed per compaction");
  });

  test("c does nothing on the other tabs", async () => {
    const api = new Api("http://x", "t");
    api.get = (async () => ({ ok: true })) as typeof api.get;
    const app = new App(api, () => ({ w: 80, h: 24 }), () => {});
    app.tab = "panes";
    app.key("c");
    await Bun.sleep(5);
    expect(renderApp(app).map(plain).join("\n")).not.toContain("Freed per compaction");
  });
});
