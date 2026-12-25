import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { openKey, openPrompt, type OpenBox } from "../tui/open-agent.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (paneId: string, agent: Pane["agent"]): Pane => ({ paneId, agent, name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;

function setup(panes: Pane[], launch: "shell" | "nvim" | null = "shell") {
  const posts: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? panes : path.includes("/screen") ? { lines: "", launch } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body?: unknown) => (posts.push({ path, body }), { ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 120, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  const screen = () => renderApp(app).map(plain).join("\n");
  return { app, posts, press, screen };
}

describe("Open an agent in a pane that has none", () => {
  test("a key picks the agent, the model is typed, Enter finishes", () => {
    const b: OpenBox = { where: "shell", agent: null, model: "" };
    expect(openKey(b, "x")).toBe("typing");
    expect(b.agent).toBeNull();
    expect(openKey(b, "c")).toBe("typing");
    expect(b.agent).toBe("claude");
    "opuz".split("").forEach((k) => openKey(b, k));
    openKey(b, "backspace");
    expect(openKey(b, "enter")).toEqual({ agent: "claude", model: "opu" });
    expect(openKey({ where: "shell", agent: "omp", model: "  " }, "enter")).toEqual({ agent: "omp", model: null });
    expect(openKey(b, "esc")).toBe("cancel");
  });

  test("the question names where it opens", () => {
    expect(openPrompt({ where: "nvim", agent: null, model: "" })).toContain("in a toggleterm float");
    expect(openPrompt({ where: "shell", agent: null, model: "" })).toContain("in this terminal");
  });

  test("O in a rex shell block opens the chosen agent with its model through the server", async () => {
    const { app, posts, press, screen } = setup([pane("rx:a1b2c3", null)]);
    await app.poll();
    app.showAll = true;
    await press("enter", "O");
    expect(screen()).toContain("Open which agent in this terminal");
    expect(screen()).toContain("o/a/c choose");
    await press("o");
    expect(screen()).toContain("Model for omp");
    expect(posts).toEqual([]);
    await press("q", "w", "e", "n", "enter");
    expect(posts).toEqual([{ path: "/api/panes/rx%3Aa1b2c3/open", body: { agent: "omp", model: "qwen" } }]);
    expect(app.toast).toEqual({ text: "Opening omp.", bad: false });
    expect(screen()).not.toContain("Model for omp");
  });

  test("Esc opens nothing, and an empty model is not sent", async () => {
    const { app, posts, press } = setup([pane("rx:a1b2c3", null)]);
    await app.poll();
    app.showAll = true;
    await press("enter", "O", "a", "esc");
    expect(posts).toEqual([]);
    await press("O", "a", "enter");
    expect(posts).toEqual([{ path: "/api/panes/rx%3Aa1b2c3/open", body: { agent: "agy", model: undefined } }]);
  });

  test("a pane with an agent, or not at a shell, is refused", async () => {
    const withAgent = setup([pane("rx:a1b2c3", "omp")]);
    await withAgent.app.poll();
    withAgent.app.showAll = true;
    await withAgent.press("enter", "O");
    expect(withAgent.app.toast).toEqual({ text: "omp already runs in this pane.", bad: true });

    const busy = setup([pane("rx:a1b2c3", null)], null);
    await busy.app.poll();
    busy.app.showAll = true;
    await busy.press("enter");
    await busy.press("O");
    expect(busy.app.toast?.bad).toBe(true);
    expect(busy.app.toast?.text).toContain("not at a shell prompt");
    expect(busy.screen()).not.toContain("Open which agent");
  });
});
