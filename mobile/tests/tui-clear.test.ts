import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (paneId: string, agent: Pane["agent"]): Pane => ({ paneId, agent, name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;

async function open(paneId: string, fail?: string) {
  const calls: string[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [pane(paneId, "omp")] : path.includes("/screen") ? { lines: "old output" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string) => {
    calls.push(path);
    if (fail) throw new Error(fail);
    return { ok: true };
  }) as typeof api.post;
  const app = new App(api, () => ({ w: 100, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  await app.poll();
  await press("enter");
  await Bun.sleep(20);
  return { app, calls, press };
}

describe("Clear a pane's screen", () => {
  test("L asks first, and only y clears the rex block", async () => {
    const { app, calls, press } = await open("rx:a1b2c3");
    await press("L");
    expect(renderApp(app).map(plain).join("\n")).toContain("Clear the screen? This also erases this pane's scrollback.");
    await press("n");
    expect(calls).toEqual([]);
    expect(app.mode.k).toBe("pane");
    await press("L", "y");
    await Bun.sleep(20);
    expect(calls).toEqual(["/api/panes/rx%3Aa1b2c3/clear"]);
    expect(app.toast).toEqual({ text: "Cleared the screen.", bad: false });
    expect(app.mode.k).toBe("pane");
  });

  test("the server's refusal is shown instead of a success note", async () => {
    const { app, press } = await open("rx:a1b2c3", "This pane is not running an agent or at a shell prompt.");
    await press("L", "y");
    await Bun.sleep(20);
    expect(app.toast).toEqual({ text: "This pane is not running an agent or at a shell prompt.", bad: true });
  });
});
