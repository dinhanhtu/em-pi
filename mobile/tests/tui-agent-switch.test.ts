import { describe, expect, test } from "bun:test";
import type { KnownRoutine, RoutineRun } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { switchFor } from "../tui/agent-switch.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const run = (error: string | null, status: RoutineRun["status"] = "failed"): RoutineRun => ({ routine: "daily", key: "k1", status, manual: false, started: "2026-12-08T01:00:00Z", finished: null, error, steps: [] }) as RoutineRun;
const known = (choices = ["omp", "claude", "agy"], value = "omp"): KnownRoutine[] => [{ name: "daily", options: [{ key: "agent", label: "Agent", choices, default: "omp", value }] } as KnownRoutine];

describe("a run stopped by a quota", () => {
  test("offers the other agents the routine names; nothing for another error, a live run or a routine with no choice", () => {
    expect(switchFor(run("individual quota reached"), known())).toEqual({ routine: "daily", current: "omp", others: ["claude", "agy"], sel: 0 });
    expect(switchFor(run("step build exited 1"), known())).toBeNull();
    expect(switchFor(run("quota reached", "running"), known())).toBeNull();
    expect(switchFor(run("quota reached"), known(["omp"]))).toBeNull();
    expect(switchFor(run("quota reached"), [])).toBeNull();
    expect(switchFor(undefined, known())).toBeNull();
  });
});

describe("a in the Inbox", () => {
  const calls: { path: string; body?: unknown }[] = [];
  const make = (error: string | null) => {
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => ({ "/api/panes": [], "/api/gates": { gates: [] }, "/api/routines": { runs: [run(error)], known: known() } } as Record<string, unknown>)[path.split("?")[0]!] ?? { ok: true }) as typeof api.get;
    api.post = (async (path: string, body?: unknown) => (calls.push({ path, body }), { ok: true })) as typeof api.post;
    return new App(api, () => ({ w: 80, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };

  test("lists the other agents, Enter sets the choice and retries the run", async () => {
    calls.length = 0;
    const app = make("individual quota reached");
    await app.poll();
    await press(app, "2");
    expect(renderApp(app).map(plain).join("\n")).toContain("a other agent");
    await press(app, "a");
    expect(renderApp(app).map(plain).join("\n")).toContain("omp looks out of quota");
    await press(app, "down", "enter");
    expect(calls).toEqual([
      { path: "/api/routines/daily/option", body: { key: "agent", value: "agy" } },
      { path: "/api/routines/daily/retry", body: {} },
    ]);
    expect(app.toast?.text).toBe("Retrying daily with agy.");
    expect(app.mode.k).toBe("list");
  });

  test("Esc leaves without a call, and a run that did not hit a quota says so", async () => {
    calls.length = 0;
    const app = make("individual quota reached");
    await app.poll();
    await press(app, "2", "a", "esc");
    expect(calls).toEqual([]);
    expect(app.mode.k).toBe("list");
    const other = make("step build exited 1");
    await other.poll();
    await press(other, "2", "a");
    expect(other.toast?.bad).toBe(true);
    expect(other.mode.k).toBe("list");
  });
});
