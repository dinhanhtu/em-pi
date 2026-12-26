import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { bulkSummary } from "../tui/bulk-model.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (paneId: string, agent: string | null, name: string): Pane => ({ paneId, agent, name, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;

function setup(panes: Pane[], answer: unknown = { ok: true, results: [] }) {
  const posts: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? panes : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body: unknown) => (posts.push({ path, body }), answer)) as typeof api.post;
  const app = new App(api, () => ({ w: 120, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  return { app, posts, press };
}

describe("One model for every listed pane", () => {
  test("M sends the typed model once, for the omp and Claude Code panes listed and no other", async () => {
    const { app, posts, press } = setup([pane("%1", "omp", "a"), pane("%2", "claude", "b"), pane("%3", "agy", "c")], {
      ok: true,
      results: [{ paneId: "%1", ok: true }, { paneId: "%2", ok: false, error: "busy", status: 409 }],
    });
    await app.poll();
    await press("M");
    expect(plain(renderApp(app).join("\n"))).toContain("Model for 2 panes");
    await press(..."qwen3.8-max".split(""), "enter");
    expect(posts).toEqual([{ path: "/api/panes/model", body: { model: "qwen3.8-max", panes: ["%1", "%2"] } }]);
    expect(app.bulkModel).toBeNull();
    expect(app.toast?.text).toBe("Model changed on 1 of 2 panes · 1 working, left alone");
  });

  test("a name the server would refuse stays in the box, and Esc or an empty name sends nothing", async () => {
    const { app, posts, press } = setup([pane("%1", "omp", "a")]);
    await app.poll();
    await press("M", "a", " ", "b", "enter");
    expect(app.bulkModel?.text).toBe("a b");
    expect(plain(renderApp(app).join("\n"))).toContain("A model name is one word");
    await press("esc", "M", "enter");
    expect(posts).toEqual([]);
    expect(app.bulkModel).toBeNull();
  });

  test("with no agent pane that takes /model listed, M says so and opens nothing", async () => {
    const { app, press } = setup([pane("%3", "agy", "c")]);
    await app.poll();
    await press("M");
    expect(app.bulkModel).toBeNull();
    expect(app.toast?.text).toContain("No omp or Claude Code pane");
  });

  test("the summary names each refused pane", () => {
    const panes = [pane("%1", "omp", "api"), pane("%2", "claude", "web")];
    expect(bulkSummary([{ paneId: "%1", ok: true }, { paneId: "%2", ok: false, error: "Only an omp pane", status: 403 }], panes)).toContain("Model changed on 1 of 2 panes · ");
    expect(bulkSummary([{ paneId: "%1", ok: true }], [panes[0]!])).toBe("Model changed on 1 of 1 pane");
  });
});
