import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { modelKey, modelPrompt, type ModelBox } from "../tui/model.ts";
import { completeModel, loadModels, modelOptionsRow } from "../tui/model-complete.ts";
import { renderApp } from "../tui/render.ts";

const MODELS = ["alibaba-token-plan/qwen4-max", "alibaba-token-plan/qwen4-plus", "anthropic/claude-opus-5", "anthropic/claude-sonnet-5", "openai/gpt-5"];

describe("finishing a model name from omp's list", () => {
  test("one match fills the box; several fill their shared start and are listed; a name found mid-way is not cut", () => {
    expect(completeModel(MODELS, "gpt")).toEqual({ text: "openai/gpt-5", matches: 1, options: [] });
    expect(completeModel(MODELS, "alibaba")).toEqual({ text: "alibaba-token-plan/qwen4-", matches: 2, options: MODELS.slice(0, 2) });
    expect(completeModel(MODELS, "claude").text).toBe("claude");
    expect(completeModel(MODELS, "claude").options).toEqual(MODELS.slice(2, 4));
    expect(completeModel(MODELS, "nope")).toEqual({ text: "nope", matches: 0, options: [] });
  });

  test("Tab at the prompt completes, says when nothing matches or no list came, and the next key clears the list", () => {
    const b: ModelBox = { text: "anthr", models: MODELS };
    expect(modelKey(b, "tab")).toBe("typing");
    expect(b.text).toBe("anthropic/claude-");
    expect(b.options).toHaveLength(2);
    modelKey(b, "o");
    expect(b.options).toBeUndefined();
    b.text = "zzz";
    modelKey(b, "tab");
    expect(modelPrompt(b)).toContain("No model matches");
    expect(b.text).toBe("zzz");
    const early: ModelBox = { text: "q" };
    modelKey(early, "tab");
    expect(modelPrompt(early)).toContain("No model list");
    expect(early.text).toBe("q");
  });

  test("the row under the prompt counts what it does not show", () => {
    expect(modelOptionsRow(MODELS.slice(0, 2))).toBe(" 2 match: alibaba-token-plan/qwen4-max  alibaba-token-plan/qwen4-plus");
    const many = Array.from({ length: 11 }, (_, i) => `p/m${i}`);
    expect(modelOptionsRow(many)).toEndWith("p/m7  +3 more");
  });

  test("the list is asked once per client, and asked again after an empty or failed answer", async () => {
    const api = new Api("http://x", null);
    let asks = 0;
    let answer: () => unknown = () => ({ models: MODELS });
    api.get = (async () => (asks++, answer())) as typeof api.get;
    expect(await loadModels(api)).toEqual(MODELS);
    await loadModels(api);
    expect(asks).toBe(1);
    const flaky = new Api("http://x", null);
    flaky.get = (async () => {
      asks++;
      throw new Error("down");
    }) as typeof flaky.get;
    expect(await loadModels(flaky)).toEqual([]);
    answer = () => ({ models: MODELS });
    flaky.get = api.get;
    expect(await loadModels(flaky)).toEqual(MODELS);
  });
});

describe("Tab in the model boxes of the text client", () => {
  const pane = { paneId: "%1", target: "0:1.1", session: "0", windowName: "w", command: "node", cwd: "/work/em-pi", focused: false, isOmp: true, agent: "omp", nested: false, busy: false, status: "idle", lastChange: Date.now() } as Pane;
  const posts: { path: string; body?: unknown }[] = [];
  const make = () => {
    const api = new Api("http://x", null);
    const routes: Record<string, () => unknown> = {
      "/api/panes": () => [pane],
      "/api/routines/models": () => ({ models: MODELS }),
      "/api/panes/%251/screen": () => ({ lines: "hello" }),
      "/api/panes/%251/account": () => ({}),
    };
    api.get = (async (path: string) => routes[path.split("?")[0]!]?.() ?? { ok: true, runs: [], gates: [] }) as typeof api.get;
    api.post = (async (path: string, body?: unknown) => (posts.push({ path, body }), { ok: true, results: [{ paneId: "%1", ok: true }] })) as typeof api.post;
    return new App(api, () => ({ w: 100, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };

  test("in an open pane, Tab finishes the name, shows the other matches, and Enter sends the finished name", async () => {
    posts.length = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", "M", "c", "l", "a", "u", "tab");
    expect(renderApp(app).join("\n")).toContain("2 match: anthropic/claude-opus-5  anthropic/claude-sonnet-5");
    await press(app, "backspace", "backspace", "backspace", "backspace", ..."gpt", "tab", "enter");
    expect(posts).toEqual([{ path: "/api/panes/%251/model", body: { model: "openai/gpt-5" } }]);
  });

  test("on the Panes list, M then Tab finishes the name for every listed pane", async () => {
    posts.length = 0;
    const app = make();
    await app.poll();
    await press(app, "M", ..."opus", "tab");
    expect(renderApp(app).join("\n")).toContain("anthropic/claude-opus-5");
    await press(app, "enter");
    expect(posts).toEqual([{ path: "/api/panes/model", body: { model: "anthropic/claude-opus-5", panes: ["%1"] } }]);
  });
});
