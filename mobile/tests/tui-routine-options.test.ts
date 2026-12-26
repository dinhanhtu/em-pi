import { describe, expect, test } from "bun:test";
import type { KnownRoutine, RoutineRun } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { optionsKey } from "../tui/routine-options.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const opts = () => [
  { key: "agent", label: "Agent", choices: ["omp", "claude", "agy"], default: "omp", value: "omp" },
  { key: "model", label: "Model", choices: ["fast"], default: "fast", value: "fast" },
];
const run = { routine: "daily", key: "k1", status: "running", manual: false, started: "2026-12-08T01:00:00Z", finished: null, error: null, steps: [] } as unknown as RoutineRun;

describe("a routine's options", () => {
  test("←→ and Enter step through the choices and wrap; an option with one choice has nothing to step to", () => {
    const o = opts();
    const s = { routine: "daily", sel: 0 };
    expect(optionsKey(s, o, "right")).toEqual({ key: "agent", value: "claude" });
    expect(optionsKey(s, o, "left")).toEqual({ key: "agent", value: "agy" });
    o[0]!.value = "agy";
    expect(optionsKey(s, o, "enter")).toEqual({ key: "agent", value: "omp" });
    optionsKey(s, o, "down");
    expect(optionsKey(s, o, "enter")).toBeNull();
    expect(optionsKey(s, o, "down")).toBeNull();
    expect(s.sel).toBe(1);
    expect(optionsKey(s, o, "esc")).toBe("back");
  });

  const calls: { path: string; body?: unknown }[] = [];
  const make = (refuse = false) => {
    const known = [{ name: "daily", options: opts(), plan: [] }] as unknown as KnownRoutine[];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => ({ "/api/panes": [], "/api/gates": { gates: [] }, "/api/routines": { runs: [run], known } } as Record<string, unknown>)[path.split("?")[0]!] ?? { ok: true }) as typeof api.get;
    api.post = (async (path: string, body?: unknown) => {
      calls.push({ path, body });
      if (refuse) throw new Error("agy is not one of: omp, claude");
      return { ok: true };
    }) as typeof api.post;
    return new App(api, () => ({ w: 80, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };

  test("O in the flow shows them, → sends the next choice and the screen shows it", async () => {
    calls.length = 0;
    const app = make();
    await app.poll();
    await press(app, "2", "f", "O");
    const text = renderApp(app).map(plain).join("\n");
    expect(text).toContain("Agent  omp (default)  1/3");
    await press(app, "right");
    expect(calls).toEqual([{ path: "/api/routines/daily/option", body: { key: "agent", value: "claude" } }]);
    expect(app.toast?.text).toBe("Agent is claude for daily's next step.");
    expect(renderApp(app).map(plain).join("\n")).toContain("Agent  claude  2/3");
    await press(app, "esc");
    expect(app.mode.k).toBe("flow");
  });

  test("a refusal is shown as worded and the value stays", async () => {
    const app = make(true);
    await app.poll();
    await press(app, "2", "f", "O", "right");
    expect(app.toast).toMatchObject({ text: "agy is not one of: omp, claude", bad: true });
    expect(renderApp(app).map(plain).join("\n")).toContain("Agent  omp (default)");
  });
});
