import { describe, expect, test } from "bun:test";
import type { Pane, PaneAccount } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { changeModel, modelAgent, modelKey, modelPrompt, type ModelBox } from "../tui/model.ts";
import { renderApp } from "../tui/render.ts";

const pane = (agent: string | null): Pane => ({ paneId: "%1", target: "0:1.1", session: "0", windowName: "w", command: "node", cwd: "/work/em-pi", focused: false, isOmp: agent === "omp", agent, nested: false, busy: false, status: "idle", lastChange: Date.now() }) as Pane;

describe("the model prompt", () => {
  test("typing edits the name; Enter hands it over trimmed; an empty name or Esc changes nothing", () => {
    const b = { text: "" };
    for (const ch of " qwen3.8-max") modelKey(b, ch);
    modelKey(b, "x");
    modelKey(b, "backspace");
    expect(modelKey(b, "enter")).toEqual({ model: "qwen3.8-max" });
    expect(modelKey({ text: "  " }, "enter")).toBe("cancel");
    expect(modelKey({ text: "a" }, "esc")).toBe("cancel");
    expect(modelPrompt(b)).toContain("qwen3.8-max");
  });

  test("a name the server would refuse stays in the box with the reason, and the next key clears it", () => {
    const b: ModelBox = { text: "" };
    for (const ch of "gpt 5") modelKey(b, ch);
    expect(modelKey(b, "enter")).toBe("typing");
    expect(modelPrompt(b)).toContain("one word");
    expect(modelPrompt(b)).toContain("gpt 5");
    modelKey(b, "backspace");
    expect(modelPrompt(b)).not.toContain("one word");
    modelKey(b, "backspace"); // the first one dropped the 5; now the space
    modelKey(b, "-");
    modelKey(b, "5");
    expect(modelKey(b, "enter")).toEqual({ model: "gpt-5" });
  });

  test("only omp and Claude Code panes are offered it", () => {
    expect([modelAgent("omp"), modelAgent("claude"), modelAgent("agy"), modelAgent(null)]).toEqual([true, true, false, false]);
  });
});

describe("changing the model of an open pane", () => {
  const calls: { path: string; body?: unknown }[] = [];
  let busyFor = 0;
  let agent: string | null = "omp";
  let account: Partial<PaneAccount> = { context: { tokens: 1, window: null, model: "claude-opus" } };
  const make = () => {
    const api = new Api("http://x", null);
    const routes: Record<string, () => unknown> = {
      "/api/panes": () => [pane(agent)],
      "/api/gates": () => ({ gates: [] }),
      "/api/routines": () => ({ runs: [] }),
      "/api/panes/%251/screen": () => ({ lines: "hello" }),
      "/api/panes/%251/account": () => account,
    };
    api.get = (async (path: string) => routes[path.split("?")[0]!]?.() ?? { ok: true }) as typeof api.get;
    api.post = (async (path: string, body?: unknown) => {
      calls.push({ path, body });
      if (path.endsWith("/model") && busyFor-- > 0) throw new Error("The agent is working: try again when it is idle.");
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

  test("M shows the pane's current model to edit, and Enter posts the new one", async () => {
    calls.length = 0;
    busyFor = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", "M");
    expect(renderApp(app).join("\n")).toContain("claude-opus");
    await press(app, ...Array(11).fill("backspace"), "q", "w", "e", "n", "enter");
    expect(calls).toEqual([{ path: "/api/panes/%251/model", body: { model: "qwen" } }]);
    expect(app.toast).toEqual({ text: "Model changed to qwen.", bad: false });
    expect(calls.some((c) => c.path.endsWith("/send"))).toBe(false);
  });

  test("a busy agent is waited out and the change then goes through; a refusal is shown, not retried", async () => {
    const api = new Api("http://x", null);
    let tries = 0;
    api.post = (async () => {
      if (++tries < 3) throw new Error("try again when it is idle");
      return { ok: true };
    }) as typeof api.post;
    let waits = 0;
    expect(await changeModel(api, "%1", "m", { stopped: () => false, onWaiting: () => waits++, wait: async () => {} })).toBe("done");
    expect([tries, waits]).toEqual([3, 2]);
    api.post = (async () => {
      throw new Error("Only an omp or Claude Code pane can change its model from here.");
    }) as typeof api.post;
    await expect(changeModel(api, "%1", "m", { stopped: () => false, onWaiting: () => {}, wait: async () => {} })).rejects.toThrow("Only an omp");
  });

  test("leaving the pane while the agent is busy cancels the wait", async () => {
    calls.length = 0;
    busyFor = 1000;
    const app = make();
    await app.poll();
    await press(app, "enter", "M", "enter");
    expect(app.toast?.text).toContain("changes when it is idle");
    app.key("esc"); // back to the list; the next retry, four seconds on, sees it
    expect(app.mode.k).toBe("list");
    busyFor = 0;
  });

  test("Esc drops the prompt; a pane that is not omp or Claude Code says so and posts nothing", async () => {
    calls.length = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", "M", "esc");
    expect(calls).toEqual([]);
    expect(app.mode).toMatchObject({ k: "pane" });
    expect((app.mode as { model?: unknown }).model).toBeUndefined();
    agent = "agy";
    const other = make();
    await other.poll();
    await press(other, "enter", "M");
    expect(other.toast?.bad).toBe(true);
    expect((other.mode as { model?: unknown }).model).toBeUndefined();
    agent = "omp";
  });
});
