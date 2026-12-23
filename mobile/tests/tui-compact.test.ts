import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { compactAgent, compactPane } from "../tui/compact.ts";
import { renderApp } from "../tui/render.ts";

const pane = (agent: string | null): Pane => ({ paneId: "%1", target: "0:1.1", session: "0", windowName: "w", command: "node", cwd: "/work/em-pi", focused: false, isOmp: agent === "omp", agent, nested: false, busy: false, status: "idle", lastChange: Date.now() }) as Pane;

describe("compacting an open pane's context", () => {
  const calls: string[] = [];
  let busyFor = 0;
  let agent: string | null = "omp";
  const make = () => {
    const api = new Api("http://x", null);
    const routes: Record<string, () => unknown> = {
      "/api/panes": () => [pane(agent)],
      "/api/gates": () => ({ gates: [] }),
      "/api/routines": () => ({ runs: [] }),
      "/api/panes/%251/screen": () => ({ lines: "hello" }),
    };
    api.get = (async (path: string) => routes[path.split("?")[0]!]?.() ?? { ok: true }) as typeof api.get;
    api.post = (async (path: string) => {
      calls.push(path);
      if (path.endsWith("/compact") && busyFor-- > 0) throw new Error("The agent is working: try again when it is idle.");
      return { ok: true };
    }) as typeof api.post;
    return new App(api, () => ({ w: 100, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };

  test("only omp, Claude Code and agy panes are offered it", () => {
    expect([compactAgent("omp"), compactAgent("claude"), compactAgent("agy"), compactAgent("gemini"), compactAgent(null)]).toEqual([true, true, true, false, false]);
  });

  test("C asks first, y posts /compact and returns to the pane; nothing is sent before the answer", async () => {
    calls.length = 0;
    busyFor = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", "C");
    expect(renderApp(app).join("\n")).toContain("Compact this pane's context?");
    expect(calls).toEqual([]);
    await press(app, "y");
    expect(calls).toEqual(["/api/panes/%251/compact"]);
    expect(app.toast).toEqual({ text: "Compacting the context.", bad: false });
    expect(app.mode).toMatchObject({ k: "pane", id: "%1" });
  });

  test("any other key at the question drops it without compacting", async () => {
    calls.length = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", "C", "n");
    expect(calls).toEqual([]);
    expect(app.mode).toMatchObject({ k: "pane" });
  });

  test("a busy agent is waited out, a refusal is thrown, and leaving the pane cancels the wait", async () => {
    const api = new Api("http://x", null);
    let tries = 0;
    api.post = (async () => {
      if (++tries < 3) throw new Error("try again when it is idle");
      return { ok: true };
    }) as typeof api.post;
    let waits = 0;
    expect(await compactPane(api, "%1", { stopped: () => false, onWaiting: () => waits++, wait: async () => {} })).toBe("done");
    expect([tries, waits]).toEqual([3, 2]);
    expect(await compactPane(api, "%1", { stopped: () => true, onWaiting: () => {}, wait: async () => {} })).toBe("stopped");
    api.post = (async () => {
      throw new Error("Only an omp, Claude Code or agy pane can compact its context.");
    }) as typeof api.post;
    await expect(compactPane(api, "%1", { stopped: () => false, onWaiting: () => {}, wait: async () => {} })).rejects.toThrow("Only an omp");
  });

  test("a pane running another agent says so and asks nothing", async () => {
    agent = "gemini";
    const app = make();
    await app.poll();
    await press(app, "enter", "C");
    expect(app.toast?.bad).toBe(true);
    expect(app.mode).toMatchObject({ k: "pane" });
    agent = "omp";
  });
});
