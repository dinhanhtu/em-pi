import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { routineSpendLines, spendLabel } from "../tui/routine-spend.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

describe("the routine spend table", () => {
  test("a heading and a row per routine; no cost shows n/a; a long name is cut; nothing when none spent", () => {
    const rows = [
      { routine: "koufu-daily-tasks", requests: 1200, cost: 41.94, tokens: 3_500_000 },
      { routine: "x".repeat(60), requests: 3, cost: 0, tokens: 900 },
    ];
    const out = routineSpendLines(rows, 80).map(plain);
    expect(out[0]).toBe("");
    expect(out[1]).toMatch(/^Routines\s+Requests\s+Cost\s+Tokens/);
    expect(out[2]).toMatch(/^koufu-daily-tasks\s+1\.2K\s+\$41\.94\s+3\.5M/);
    expect(out[3]).toMatch(/\s+n\/a\s/);
    expect(out[3]!.startsWith("x".repeat(20))).toBe(true);
    expect([...out[3]!].length).toBeLessThanOrEqual(80);
    expect(routineSpendLines([], 80)).toEqual([]);
  });
});

describe("Stats in the text client", () => {
  const make = (routines: () => unknown) => {
    const api = new Api("http://x", "t");
    const agents = [{ source: "omp", available: true, requests: 10, cost: 2, tokens: 1000, asOf: null }];
    api.get = (async (path: string) => {
      const p = path.split("?")[0]!;
      if (p === "/api/stats/routines") return routines();
      return ({ "/api/panes": [], "/api/gates": { gates: [] }, "/api/routines": { runs: [] }, "/api/stats/summary": { agents } } as Record<string, unknown>)[p] ?? { ok: true };
    }) as typeof api.get;
    return new App(api, () => ({ w: 80, h: 24 }), () => {});
  };

  test("the routines are listed under the agents; the range keys reload them", async () => {
    const seen: string[] = [];
    const app = make(() => ({ routines: [{ routine: "em-pi-features", requests: 5, cost: 1.5, tokens: 2000 }] }));
    const get = app.api.get.bind(app.api);
    app.api.get = (async (path: string) => (seen.push(path), get(path))) as typeof app.api.get;
    app.tab = "stats";
    await app.loadStats();
    const screen = renderApp(app).map(plain).join("\n");
    expect(screen).toContain("em-pi-features");
    expect(screen).toContain("$1.50");
    app.key("]");
    await Bun.sleep(20);
    expect(seen.some((p) => p.startsWith("/api/stats/routines?range=30d"))).toBe(true);
  });

  test("a server without the routines call still shows the agents", async () => {
    const app = make(() => {
      throw new Error("404");
    });
    app.tab = "stats";
    await app.loadStats();
    const screen = renderApp(app).map(plain).join("\n");
    expect(screen).toContain("Requests");
    expect(screen).not.toContain("Routines");
  });
});

describe("a routine's spend on its Inbox row", () => {
  const row = (cost: number, tokens: number) => ({ routine: "r", requests: 1, cost, tokens });

  test("today and 7 days; tokens when no price; $0.00 for a quiet day; nothing before the week loaded", () => {
    expect(spendLabel(row(41.94, 9), row(78.65, 9))).toBe("today $41.94 · 7d $78.65");
    expect(spendLabel(row(0, 2500), row(0, 900_000))).toBe("today 2.5K tokens · 7d 900K tokens");
    expect(spendLabel(undefined, row(3, 1))).toBe("today $0.00 · 7d $3.00");
    expect(spendLabel(row(1, 1), undefined)).toBe("");
  });

  test("a running routine's Inbox row carries it once loaded, and the Inbox still draws when the call fails", async () => {
    const api = new Api("http://x", "t");
    let fail = false;
    api.get = (async (path: string) => {
      const [p, q] = path.split("?");
      if (p === "/api/stats/routines") {
        if (fail) throw new Error("404");
        return { routines: [{ routine: "em-pi-features", requests: 5, cost: q === "range=today" ? 1.5 : 6, tokens: 10 }] };
      }
      if (p === "/api/routines") return { runs: [{ routine: "em-pi-features", status: "running", runKey: "k", steps: [] }] };
      return ({ "/api/panes": [], "/api/gates": { gates: [] } } as Record<string, unknown>)[p!] ?? { ok: true };
    }) as typeof api.get;
    const app = new App(api, () => ({ w: 100, h: 24 }), () => {});
    app.tab = "inbox";
    await app.poll();
    await Bun.sleep(20);
    expect(renderApp(app).map(plain).join("\n")).toContain("running · today $1.50 · 7d $6.00");

    const bad = new App(Object.assign(new Api("http://x", "t"), { get: api.get }), () => ({ w: 100, h: 24 }), () => {});
    fail = true;
    bad.tab = "inbox";
    await bad.poll();
    await Bun.sleep(20);
    const screen = renderApp(bad).map(plain).join("\n");
    expect(screen).toContain("em-pi-features");
    expect(screen).not.toContain("today");
  });
});
