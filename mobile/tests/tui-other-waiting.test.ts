import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { otherWaiting } from "../tui/other-waiting.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (id: string, over: Partial<Pane> = {}): Pane =>
  ({ paneId: id, agent: "omp", busy: false, status: "idle", ghost: null, name: id, cwd: `/w/${id}`, pinnedAt: null, lastChange: 0, watching: false, ...over }) as unknown as Pane;

function setup(panes: Pane[]) {
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? panes : path.includes("/screen") ? { lines: "screen" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async () => ({ ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 200, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(0));
  };
  return { app, press };
}

describe("another pane waiting while one is open", () => {
  test("names the one pane, counts several, and ignores the open pane, shells and panes not waiting", () => {
    const list = [pane("a", { status: "attention" }), pane("b"), pane("sh", { agent: null, status: "attention" })];
    expect(otherWaiting(list, "a")).toBeNull();
    expect(otherWaiting(list, "b")).toEqual({ label: "a needs you", id: "a" });
    list.push(pane("c", { status: "attention" }));
    expect(otherWaiting(list, "b")).toEqual({ label: "2 other panes need you", id: null });
  });

  test("a rex pane's id survives the banner's link", () => {
    expect(otherWaiting([pane("rx:abc12", { name: "rex", status: "attention" }), pane("a")], "a")).toEqual({ label: "rex needs you", id: "rx:abc12" });
  });

  test("the banner shows under the title and o opens the waiting rex pane, moving the list cursor", async () => {
    const { app, press } = setup([pane("a"), pane("rx:abc12", { name: "rex", status: "attention" })]);
    await app.poll();
    await press("down", "enter");
    expect(app.mode).toMatchObject({ k: "pane", id: "a" });
    const screen = plain(renderApp(app).join("\n"));
    expect(screen).toContain("rex needs you · o opens it");
    await press("o");
    expect(app.mode).toMatchObject({ k: "pane", id: "rx:abc12" });
    expect(app.sel.panes).toBe(0);
    expect(plain(renderApp(app).join("\n"))).not.toContain("o opens it"); // the open pane itself waits, so its title says "needs you"
  });

  test("with several waiting o goes to the Panes list", async () => {
    const { app, press } = setup([pane("a"), pane("b", { status: "attention" }), pane("c", { status: "attention" })]);
    await app.poll();
    await press("down", "down", "enter");
    expect(app.mode).toMatchObject({ k: "pane", id: "a" });
    await press("o");
    expect(app.mode).toEqual({ k: "list" });
    expect(app.tab).toBe("panes");
  });

  test("with nothing waiting o says so and the hint does not offer it", async () => {
    const { app, press } = setup([pane("a"), pane("b")]);
    await app.poll();
    await press("enter");
    expect(plain(renderApp(app).join("\n"))).not.toContain("o opens it"); // the open pane itself waits, so its title says "needs you"
    await press("o");
    expect(app.mode).toMatchObject({ k: "pane", id: "a" });
    expect(app.toast).toEqual({ text: "No other pane needs you.", bad: true });
  });
});
