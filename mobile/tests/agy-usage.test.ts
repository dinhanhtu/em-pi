import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ownTokens, totalTokens, usageTotals } from "../agy-totals.ts";
import { buildTokenReport } from "../token-stats.ts";
import { parseGen, parseStep } from "../agy-usage.ts";
import { readBattery } from "../system.ts";

// Minimal protobuf writer for fixtures.
const varint = (n: number): number[] => {
  const out: number[] = [];
  while (n >= 128) {
    out.push((n % 128) | 128);
    n = Math.floor(n / 128);
  }
  return [...out, n];
};
const v = (f: number, n: number): number[] => [...varint(f * 8), ...varint(n)];
const b = (f: number, body: number[] | string): number[] => {
  const bytes = typeof body === "string" ? [...new TextEncoder().encode(body)] : body;
  return [...varint(f * 8 + 2), ...varint(bytes.length), ...bytes];
};
const usage = (id: string): number[] => [...v(1, 1016), ...v(2, 2500), ...v(3, 490), ...v(5, 36631), ...b(11, id)];

describe("agy usage decoding", () => {
  test("a step carries usage and time; a gen blob carries the model under the same request id", () => {
    const step = new Uint8Array([...b(1, v(1, 1_795_775_501)), ...b(9, usage("req-1"))]);
    const gen = new Uint8Array(b(1, [...b(4, usage("req-1")), ...b(21, "Gemini 3.1 Pro (High)")]));
    expect(parseStep(step)).toEqual({ key: "req-1", ts: 1_795_775_501_000, model: "", input: 2500, output: 490, cacheRead: 36631 });
    expect(parseGen(gen)).toEqual({ key: "req-1", model: "Gemini 3.1 Pro (High)" });
  });

  test("falls back to the model alias and rejects blobs without usage", () => {
    const gen = new Uint8Array(b(1, [...b(4, usage("r")), ...b(19, "gemini-4-hydrogen")]));
    expect(parseGen(gen)?.model).toBe("gemini-4-hydrogen");
    expect(parseStep(new Uint8Array(b(1, v(1, 5))))).toBeNull();
    expect(parseStep(new Uint8Array([0xff, 0xff]))).toBeNull();
  });
});

describe("buildTokenReport", () => {
  const NOW = new Date(2026, 11, 3, 12).getTime();
  const row = (ts: number, model: string, project: string, output: number) => ({ ts, model, project, input: 10, output, cacheRead: 90 });
  const rows = [row(NOW - 1000, "pro", "em", 100), row(NOW - 2000, "flash", "em", 50), row(NOW - 3 * 86_400_000, "pro", "koufu", 10), row(NOW - 90 * 86_400_000, "pro", "old", 999)];

  test("ranks by tokens and leaves out rows before the range", () => {
    const r = buildTokenReport("agy", "7d", rows, NOW);
    expect(r.source).toBe("agy");
    expect(r.overall.requests).toBe(3);
    expect(r.byFolder.map((g) => g.name)).toEqual(["em", "koufu"]);
    expect(r.byModel[0]).toMatchObject({ name: "pro", requests: 2, output: 110 });
    expect(r.overall.cacheRate).toBeCloseTo(0.9);
    expect(r.series.reduce((n, s) => n + s.requests, 0)).toBe(3);
    expect(r.overall.cost).toBe(0);
  });

  test("an empty range has no newest request", () => {
    expect(buildTokenReport("agy", "today", [], NOW).asOf).toBeNull();
  });
});

describe("readBattery", () => {
  const dir = mkdtempSync(join(tmpdir(), "power-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const bat = (name: string, files: Record<string, string>) => {
    mkdirSync(join(dir, name), { recursive: true });
    for (const [k, val] of Object.entries(files)) writeFileSync(join(dir, name, k), `${val}\n`);
  };

  test("reports minutes left only while discharging", () => {
    bat("BAT0", { capacity: "50", status: "Discharging", energy_now: "30000000", power_now: "15000000" });
    expect(readBattery(dir)).toEqual({ percent: 50, status: "Discharging", minutesLeft: 120 });
    bat("BAT0", { capacity: "95", status: "Not charging", energy_now: "30000000", power_now: "0" });
    expect(readBattery(dir)).toEqual({ percent: 95, status: "Not charging", minutesLeft: null });
  });

  test("no battery directory means null", () => {
    expect(readBattery(join(dir, "missing"))).toBeNull();
  });
});

describe("totalTokens", () => {
  const row = (conversation: string, tokens: number) => ({ ts: 1, model: "m", project: "p", conversation, input: tokens, output: 0, cacheRead: 0 });

  test("a conversation's total includes its sub-agents, and siblings stay apart", () => {
    const parents = new Map([["sub", "main"], ["subsub", "sub"]]);
    const t = totalTokens([row("main", 10), row("sub", 5), row("subsub", 1), row("other", 7)], parents);
    expect([t.get("main"), t.get("sub"), t.get("subsub"), t.get("other")]).toEqual([16, 6, 1, 7]);
  });

  test("own tokens leave the sub-agents out, so own + sub-agents = total", () => {
    const rows = [row("main", 10), row("sub", 5), row("main", 2)];
    const own = ownTokens(rows);
    const total = totalTokens(rows, new Map([["sub", "main"]]));
    expect([own.get("main"), own.get("sub")]).toEqual([12, 5]);
    expect(own.get("main")! + own.get("sub")!).toBe(total.get("main")!);
  });

  test("usage splits input and output, rolls up the tree, and names each conversation's own model", () => {
    const r = (conversation: string, model: string, input: number, output: number, cacheRead = 0) => ({ ts: 1, model, project: "p", conversation, input, output, cacheRead });
    const u = usageTotals([r("main", "opus", 10, 4, 100), r("main", "opus", 10, 1), r("main", "haiku", 1, 1), r("sub", "haiku", 5, 2, 50)], new Map([["sub", "main"]]));
    expect(u.get("main")).toEqual({ tokens: 184, input: 26, output: 8, model: "opus" }); // everything below counts, the model is its own
    expect(u.get("sub")).toEqual({ tokens: 57, input: 5, output: 2, model: "haiku" });
    expect(usageTotals([r("x", "unknown", 1, 1)], new Map()).get("x")!.model).toBeUndefined();
  });

  test("an estimate prices each request at its model's rate, rolls up the tree, and flags unpriced requests", () => {
    const r = (conversation: string, model: string, input: number, output: number, cacheRead = 0) => ({ ts: 1, model, project: "p", conversation, input, output, cacheRead });
    const rates = new Map([["gemini-3-1-pro", { input: 2e-6, output: 12e-6, cacheRead: 0.2e-6 }]]);
    const u = usageTotals([r("main", "Gemini 3.1 Pro (High)", 1_000_000, 100_000, 5_000_000), r("sub", "Gemini 3.1 Pro (Low)", 500_000, 0), r("sub", "Mystery 9", 10, 10), r("lone", "Mystery 9", 10, 10)], new Map([["sub", "main"]]), rates);
    expect(u.get("sub")).toMatchObject({ cost: 1, costEst: true, costPartial: true });
    expect(u.get("main")!.cost).toBeCloseTo(2 + 1.2 + 1 + 1); // its own 4.2 plus the sub-agent's 1
    expect(u.get("main")!.costPartial).toBe(true); // a sub-agent request had no rate
    expect(u.get("lone")!.cost).toBeUndefined();
    // A request with no recorded model is priced as its conversation's usual one, so it is not flagged.
    const u2 = usageTotals([r("c", "Gemini 3.1 Pro (High)", 1_000_000, 0), r("c", "unknown", 1_000_000, 0)], new Map(), rates);
    expect(u2.get("c")!.cost).toBe(4);
    expect("costPartial" in u2.get("c")!).toBe(false);
    expect(usageTotals([r("x", "Gemini 3.1 Pro", 1, 1)], new Map()).get("x")!.cost).toBeUndefined(); // no rates given: no estimate
  });

  test("a parent cycle in corrupt data cannot loop", () => {
    const t = totalTokens([row("a", 3)], new Map([["a", "b"], ["b", "a"]]));
    expect([t.get("a"), t.get("b")]).toEqual([3, 3]);
  });
});
