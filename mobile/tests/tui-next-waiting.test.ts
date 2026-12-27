import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { nextWaiting } from "../tui/next-waiting.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (id: string, over: Partial<Pane> = {}): Pane =>
  ({ paneId: id, agent: "omp", busy: false, status: "idle", ghost: null, name: id, cwd: `/w/${id}`, pinnedAt: null, lastChange: 0, watching: false, ...over }) as unknown as Pane;

describe("nextWaiting", () => {
  test("skips panes that do not wait and shells, and wraps round to the top", () => {
    const list = [pane("a", { status: "attention" }), pane("b"), pane("sh", { agent: null, status: "attention" }), pane("c", { status: "attention" })];
    expect(nextWaiting(list, 0)).toBe(3);
    expect(nextWaiting(list, 3)).toBe(0);
    expect(nextWaiting(list, 1)).toBe(3);
  });

  test("is -1 when nothing waits, and finds the only waiting pane from its own row", () => {
    expect(nextWaiting([pane("a"), pane("sh", { agent: null, status: "attention" })], 0)).toBe(-1);
    expect(nextWaiting([pane("a", { status: "attention" }), pane("b")], 0)).toBe(0);
  });
});

describe("u on the Panes list", () => {
  function setup(panes: Pane[]) {
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => (path === "/api/panes" ? panes : { gates: [], runs: [] })) as typeof api.get;
    api.post = (async () => ({ ok: true })) as typeof api.post;
    const app = new App(api, () => ({ w: 240, h: 20 }), () => {});
    const press = async (...keys: string[]) => {
      for (const k of keys) (app.key(k), await Bun.sleep(0));
    };
    return { app, press };
  }

  test("moves the cursor to the waiting pane, offers u only while one waits, and says so when none does", async () => {
    const { app, press } = setup([pane("a"), pane("b"), pane("c", { status: "attention" })]);
    await app.poll();
    expect(plain(renderApp(app).join("\n"))).toContain("u next waiting");
    const waitingAt = (app as unknown as { listed(): Pane[] }).listed().findIndex((p) => p.paneId === "c");
    await press("u");
    expect(app.sel.panes).toBe(waitingAt);

    const idle = setup([pane("a"), pane("b")]);
    await idle.app.poll();
    expect(plain(renderApp(idle.app).join("\n"))).not.toContain("u next waiting");
    await idle.press("u");
    expect(idle.app.sel.panes).toBe(0);
    expect(plain(renderApp(idle.app).join("\n"))).toContain("No pane needs you.");
  });
});
