import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { NAME_MAX, renameKey } from "../tui/rename.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (paneId: string, name: string | null): Pane => ({ paneId, agent: "omp", name, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;

function setup(panes: Pane[]) {
  const posts: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? panes : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body: unknown) => (posts.push({ path, body }), { ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 90, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  return { app, posts, press };
}

describe("Name a pane", () => {
  test("n starts from the current name, and Enter saves what was typed over it", async () => {
    const { app, posts, press } = setup([pane("%3", "api")]);
    await app.poll();
    await press("n");
    expect(plain(renderApp(app).join("\n"))).toContain("Name: api");
    await press("backspace", "backspace", "backspace", "w", "e", "b", " ", "2", "enter");
    expect(posts).toEqual([{ path: "/api/panes/%253/name", body: { name: "web 2" } }]);
    expect(app.renaming).toBeNull();
    expect(app.toast?.text).toBe("Named it web 2.");
  });

  test("Esc leaves the name alone, and an emptied name clears it", async () => {
    const { app, posts, press } = setup([pane("%3", "api")]);
    await app.poll();
    await press("n", "x", "esc");
    expect(posts).toEqual([]);
    await press("n", "backspace", "backspace", "backspace", "enter");
    expect(posts.map((p) => p.body)).toEqual([{ name: "" }]);
    expect(app.toast?.text).toBe("Cleared the name of api.");
  });

  test("letters typed while naming are not list shortcuts, and typing stops at the length the server accepts", async () => {
    const { app, posts, press } = setup([pane("%3", null)]);
    await app.poll();
    await press("n", "q", "X", "p");
    expect(app.quit).toBe(false);
    expect(app.renaming?.text).toBe("qXp");
    const r = { id: "%3", text: "a".repeat(NAME_MAX) };
    expect(renameKey(r, "b")).toBe("typing");
    expect(r.text.length).toBe(NAME_MAX);
    expect(posts).toEqual([]);
  });
});
