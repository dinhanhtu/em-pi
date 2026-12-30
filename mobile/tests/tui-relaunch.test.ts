import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { relaunchAsk } from "../tui/relaunch.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (paneId: string, agent: Pane["agent"]): Pane => ({ paneId, agent, name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;

async function open(p: Pane, size = { w: 80, h: 20 }) {
  const calls: string[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [p] : path.includes("/screen") ? { lines: "" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string) => (calls.push(path), {})) as typeof api.post;
  const app = new App(api, () => size, () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  await app.poll();
  await press("enter");
  return { app, calls, press };
}

describe("New session, Resume last and Restart", () => {
  test("the phone's wording, and a rex pane is refused", () => {
    expect(relaunchAsk("%3", "omp", "restart")).toEqual({ ask: "Restart omp? The running one is stopped and started again with the same command line. (y/n)" });
    expect(relaunchAsk("%3", "omp", "resume")).toEqual({ ask: "Stop omp and resume the last session in this directory? (y/n)" });
    expect(relaunchAsk("rx:a1b2c3", "omp", "new")).toHaveProperty("refuse");
    expect(relaunchAsk("%3", null, "new")).toHaveProperty("refuse");
  });

  test("R asks first, and only y posts the restart", async () => {
    const { app, calls, press } = await open(pane("%3", "omp"));
    await press("R");
    expect(renderApp(app).map(plain).join("\n")).toContain("Restart omp?");
    await press("n");
    expect(calls).toEqual([]);
    await press("R", "y");
    expect(calls).toEqual(["/api/panes/%253/restart"]);
    expect(app.toast?.bad).toBe(false);
  });

  test("N and U post new and resume", async () => {
    const { calls, press } = await open(pane("%3", "claude"));
    await press("N", "y", "U", "y");
    expect(calls).toEqual(["/api/panes/%253/new", "/api/panes/%253/resume"]);
  });

  test("on an rx: pane nothing is asked or posted", async () => {
    const { app, calls, press } = await open(pane("rx:a1b2c3", "omp"));
    await press("R");
    expect(app.mode.k).toBe("pane");
    expect(app.toast?.bad).toBe(true);
    expect(calls).toEqual([]);
  });

  test("the pane's key hint offers N/U/R on a tmux pane and not on an rx: pane, which refuses them", async () => {
    const wide = { w: 300, h: 30 };
    const tmux = await open(pane("%3", "omp"), wide);
    expect(renderApp(tmux.app).map(plain).join("\n")).toContain("N/U/R new/resume/restart");
    const rex = await open(pane("rx:a1b2c3", "omp"), wide);
    const text = renderApp(rex.app).map(plain).join("\n");
    expect(text).toContain("X close");
    expect(text).not.toContain("N/U/R");
  });
});
