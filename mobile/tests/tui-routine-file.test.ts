import { describe, expect, test } from "bun:test";
import type { RoutineRun } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { routineFileLines } from "../tui/routine-file.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const yaml = "# every morning\nname: daily\nsteps:\n\t- id: scan\n";
const run = { routine: "daily", key: "k", status: "failed", manual: false, started: "2026-12-10T10:00:00Z", finished: "2026-12-10T10:20:00Z", error: null, steps: [] } as unknown as RoutineRun;

describe("a routine's file in the text client", () => {
  test("lines are headed by the name and count, a tab is narrowed, and no row runs past the width", () => {
    const out = routineFileLines({ routine: "daily", yaml, from: 0 }, 12).map(plain);
    expect(routineFileLines({ routine: "daily", yaml, from: 0 }, 80).map(plain)[0]).toBe("daily · 4 lines");
    expect(out[2]).toBe("# every mor…");
    expect(out[5]).toBe("  - id: scan");
    expect(out.every((l) => [...l].length <= 12)).toBe(true);
  });

  const make = (known: object[]) => {
    const api = new Api("http://x", "t");
    const asked: string[] = [];
    api.get = (async (path: string) => {
      asked.push(path);
      return ({ "/api/panes": [], "/api/gates": { gates: [] }, "/api/routines": { runs: [run], known }, "/api/routine-file": { ok: true, yaml } } as Record<string, unknown>)[path.split("?")[0]!] ?? { ok: true };
    }) as typeof api.get;
    return { app: new App(api, () => ({ w: 80, h: 20 }), () => {}), asked };
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };

  test("v in a routine's flow reads its file by path, and q returns to the flow", async () => {
    const { app, asked } = make([{ name: "daily", file: "/home/x/.em/routines/daily.yml", plan: [] }]);
    await app.poll();
    await press(app, "2", "f", "v");
    expect(asked).toContain("/api/routine-file?file=%2Fhome%2Fx%2F.em%2Froutines%2Fdaily.yml");
    expect(renderApp(app).map(plain).join("\n")).toContain("name: daily");
    await press(app, "q");
    expect(app.mode.k).toBe("flow");
  });

  test("a routine whose file is not listed says so and stays on the flow", async () => {
    const { app } = make([{ name: "daily", plan: [] }]);
    await app.poll();
    await press(app, "2", "f", "v");
    expect(app.toast?.bad).toBe(true);
    expect(app.mode.k).toBe("flow");
  });
});
