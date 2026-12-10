import { describe, expect, test } from "bun:test";
import type { KnownRoutine, RoutineRun } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { flowLines } from "../tui/flow.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const plan: KnownRoutine["plan"] = [
  { id: "scan", kind: "http", what: "GET https://x.test", timeout: "30m" },
  { id: "each", kind: "each", what: "over items", timeout: "30m", steps: [{ id: "one", kind: "sh", what: "echo hi", timeout: null }] },
  { id: "post", kind: "run", what: "", timeout: "5m" },
];
const failed = { routine: "daily", key: "k", status: "failed", manual: false, started: "2026-12-10T10:00:00Z", finished: "2026-12-10T10:20:00Z", error: null, steps: [{ id: "scan", status: "done" }, { id: "each", status: "failed", error: "exit 1" }] } as RoutineRun;

describe("a routine's plan as a text flow", () => {
  test("a line a step with its mark and state, a loop body indented, the error under a failed step, and unreached steps named", () => {
    const out = flowLines("daily", plan, failed, 80).map(plain);
    expect(out[0]).toBe("daily · latest run failed");
    expect(out).toContain("✓ scan http · done · 30m");
    expect(out).toContain("✗ each each · failed · 30m");
    expect(out).toContain("  exit 1");
    expect(out).toContain("  · one sh");
    expect(out).toContain("○ post run · not reached · 5m");
    expect(out.every((l) => [...l].length <= 80)).toBe(true);
  });

  test("without a run the steps are only planned; without a plan it says so", () => {
    expect(flowLines("daily", plan, undefined, 80).map(plain).slice(0, 3)).toEqual(["daily · not run yet", "", "○ scan http · 30m"]);
    expect(flowLines("daily", [], undefined, 80).map(plain)[1]).toBe("This routine has no plan to draw.");
  });
});

describe("f in the Inbox", () => {
  const make = () => {
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => ({ "/api/panes": [], "/api/gates": { gates: [] }, "/api/routines": { runs: [failed], known: [{ name: "daily", plan }] } } as Record<string, unknown>)[path.split("?")[0]!] ?? { ok: true }) as typeof api.get;
    return new App(api, () => ({ w: 80, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };

  test("opens the selected routine's flow, scrolls, and Esc returns", async () => {
    const app = make();
    await app.poll();
    await press(app, "2");
    expect(renderApp(app).map(plain).join("\n")).toContain("f flow");
    await press(app, "f");
    const screen = renderApp(app).map(plain).join("\n");
    expect(screen).toContain("✗ each each");
    expect(screen).toContain("q back");
    await press(app, "G", "g");
    expect(app.mode.k).toBe("flow");
    await press(app, "esc");
    expect(app.mode.k).toBe("list");
  });

  test("with no routine row selected it says so and stays on the list", async () => {
    const app = make();
    await app.poll();
    app.runs = [];
    await press(app, "2", "f");
    expect(app.toast?.bad).toBe(true);
    expect(app.mode.k).toBe("list");
  });
});
