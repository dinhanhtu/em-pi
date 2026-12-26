import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const base = { paneId: "rx:a1b2c3", agent: "omp", name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;

async function open(fail?: string) {
  const calls: [string, unknown][] = [];
  let pane = base;
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [pane] : path.includes("/screen") ? { lines: "working" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body: unknown) => {
    calls.push([path, body]);
    if (fail) throw new Error(fail);
    const b = body as { pinned?: boolean; on?: boolean };
    pane = { ...pane, pinnedAt: b.pinned === undefined ? pane.pinnedAt : b.pinned ? 1 : null, watching: b.on ?? pane.watching } as Pane;
    return { ok: true };
  }) as typeof api.post;
  const app = new App(api, () => ({ w: 100, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
    await Bun.sleep(20);
  };
  await app.poll();
  await press("enter");
  return { app, calls, press };
}

describe("Pin and Notify in an open rex pane", () => {
  test("W asks for a note when the run ends, marks the title, and a second W cancels it", async () => {
    const { app, calls, press } = await open();
    await press("W");
    expect(calls).toEqual([["/api/panes/rx%3Aa1b2c3/watch", { on: true }]]);
    expect(app.mode.k).toBe("pane");
    expect(renderApp(app).map(plain).join("\n")).toContain("· watching");
    await press("W");
    expect(calls[1]).toEqual(["/api/panes/rx%3Aa1b2c3/watch", { on: false }]);
    expect(app.toast?.text).toContain("Stopped watching");
    expect(renderApp(app).map(plain).join("\n")).not.toContain("· watching");
  });

  test("p pins and unpins the open pane", async () => {
    const { app, calls, press } = await open();
    await press("p");
    expect(calls).toEqual([["/api/panes/rx%3Aa1b2c3/pin", { pinned: true }]]);
    expect(renderApp(app).map(plain).join("\n")).toContain("★ pinned");
    await press("p");
    expect(calls[1]).toEqual(["/api/panes/rx%3Aa1b2c3/pin", { pinned: false }]);
  });

  test("the server's refusal is shown, not a success note", async () => {
    const { app, press } = await open("Nothing is running in this pane.");
    await press("W");
    expect(app.toast).toEqual({ text: "Nothing is running in this pane.", bad: true });
  });
});
