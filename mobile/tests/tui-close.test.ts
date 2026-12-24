import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { closePrompt } from "../tui/close.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (paneId: string, agent: Pane["agent"]): Pane => ({ paneId, agent, name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;

function setup(panes: Pane[], closed: { paneClosed: boolean } = { paneClosed: true }) {
  const calls: string[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? panes : path.includes("/screen") ? { lines: "" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string) => (calls.push(path), closed)) as typeof api.post;
  const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  return { app, calls, press };
}

describe("Close an agent", () => {
  test("an agent pane is closed, any other pane removed", () => {
    expect(closePrompt(pane("rx:a1b2c3", "omp"))).toBe("Close omp? It is stopped. (y/n)");
    expect(closePrompt(undefined)).toBeNull();
  });

  test("X asks first, and only y closes the rex block", async () => {
    const { app, calls, press } = setup([pane("rx:a1b2c3", "omp")]);
    await app.poll();
    await press("X");
    expect(renderApp(app).map(plain).join("\n")).toContain("Close omp?");
    await press("n");
    expect(calls).toEqual([]);
    await press("X", "y");
    expect(calls).toEqual(["/api/panes/rx%3Aa1b2c3/close"]);
    expect(app.toast).toEqual({ text: "Closed omp and its pane.", bad: false });
  });

  test("X on a rex shell asks, and y removes the block", async () => {
    const { app, calls, press } = setup([pane("rx:a1b2c3", null)], { paneClosed: true });
    await app.poll();
    app.showAll = true;
    await press("X");
    expect(closePrompt(pane("rx:a1b2c3", null))).toBe("Remove em-pi? Whatever runs in it is stopped. (y/n)");
    expect(renderApp(app).map(plain).join("\n")).toContain("Remove em-pi?");
    await press("n");
    expect(calls).toEqual([]);
    await press("X", "y");
    expect(calls).toEqual(["/api/panes/rx%3Aa1b2c3/remove"]);
    expect(app.toast).toEqual({ text: "Removed em-pi.", bad: false });
  });

  test("X inside an open rex pane asks, and y closes it and returns to the list", async () => {
    const { app, calls, press } = setup([pane("rx:a1b2c3", "omp")]);
    await app.poll();
    await press("enter");
    expect(app.mode.k).toBe("pane");
    await press("X");
    expect(renderApp(app).map(plain).join("\n")).toContain("Close omp?");
    await press("n");
    expect(calls).toEqual([]);
    await press("X", "y");
    expect(calls).toEqual(["/api/panes/rx%3Aa1b2c3/close"]);
    expect(app.mode.k).toBe("list");
  });

  test("a pane that is already gone counts as removed", async () => {
    const { app, press } = setup([pane("rx:a1b2c3", null)]);
    app.api.post = (async () => { throw new Error("Pane no longer exists."); }) as typeof app.api.post;
    await app.poll();
    app.showAll = true;
    await press("X", "y");
    expect(app.toast?.bad).toBe(false);
  });

  test("another failure is shown", async () => {
    const { app, press } = setup([pane("%3", null)]);
    app.api.post = (async () => { throw new Error("The pane did not close."); }) as typeof app.api.post;
    await app.poll();
    app.showAll = true;
    await press("X", "y");
    expect(app.toast).toEqual({ text: "The pane did not close.", bad: true });
  });

  test("an agent that left its shell behind says so", async () => {
    const { app, press } = setup([pane("%3", "claude")], { paneClosed: false });
    await app.poll();
    await press("X", "y");
    expect(app.toast?.text).toBe("Closed claude.");
  });
});
