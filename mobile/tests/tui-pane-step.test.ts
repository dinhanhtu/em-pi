import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { stepPane } from "../tui/pane-step.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const at = (id: string): Pane =>
  ({ paneId: id, agent: "omp", busy: false, status: "idle", ghost: null, name: id, cwd: `/w/${id}`, pinnedAt: null, watching: false }) as unknown as Pane;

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

describe("stepping between open panes", () => {
  test("the neighbour wraps at both ends, and a lone or unlisted pane has none", () => {
    const list = [at("a"), at("b"), at("c")];
    expect(stepPane(list, "a", 1)).toBe(1);
    expect(stepPane(list, "c", 1)).toBe(0);
    expect(stepPane(list, "a", -1)).toBe(2);
    expect(stepPane([at("a")], "a", 1)).toBe(-1);
    expect(stepPane(list, "gone", 1)).toBe(-1);
  });

  test("] and [ open the next and previous pane and move the list cursor with them", async () => {
    const { app, press } = setup([at("a"), at("b"), at("c")]);
    await app.poll();
    await press("enter");
    expect(plain(renderApp(app).join("\n"))).toContain("[ ] other pane");
    await press("]");
    expect(app.mode).toMatchObject({ k: "pane", id: "b" });
    expect(app.sel.panes).toBe(1);
    await press("[", "[");
    expect(app.mode).toMatchObject({ k: "pane", id: "c" });
    expect(app.sel.panes).toBe(2);
  });

  test("with one pane listed ] says so, stays, and the hint does not offer it", async () => {
    const { app, press } = setup([at("a")]);
    await app.poll();
    await press("enter");
    expect(plain(renderApp(app).join("\n"))).not.toContain("[ ] other pane");
    await press("]");
    expect(app.mode).toMatchObject({ k: "pane", id: "a" });
    expect(app.toast).toEqual({ text: "No other pane is listed.", bad: true });
  });

  test("in keys mode [ and ] still go to the pane", async () => {
    const { app, press } = setup([at("a"), at("b")]);
    await app.poll();
    await press("enter", "K", "]");
    expect(app.mode).toMatchObject({ k: "pane", id: "a" });
  });
});
