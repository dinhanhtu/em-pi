import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { paneKeyName } from "../tui/pane-keys.ts";
import { renderApp } from "../tui/render.ts";
import { parseKeys } from "../tui/term.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;

async function open() {
  const posts: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [pane] : path.includes("/screen") ? { lines: "screen" } : path.endsWith("/approval") ? { approval: null } : path.endsWith("/ask") ? { ask: null } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body: unknown) => (posts.push({ path, body }), { ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 100, h: 20 }), () => {});
  await app.poll();
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  await press("enter");
  return { app, posts, press };
}

describe("Keys mode in an open pane", () => {
  test("what a terminal sends maps to the names the server's key route takes, and words are not forwarded", () => {
    const sent = parseKeys("\x1b[A\x1b[D\x7f\r\x1b\t\x1b[Z\x15\x17\x1b[5~y");
    expect(sent.map(paneKeyName)).toEqual(["Up", "Left", "BSpace", "Enter", "Escape", "Tab", "BTab", "C-u", "C-w", "PageUp", "y"]);
    expect(paneKeyName("a")).toBeNull();
    expect(paneKeyName("1")).toBeNull();
  });

  test("arrows, Backspace and ^C reach a rex pane, and Esc is forwarded instead of leaving the pane", async () => {
    const { app, posts, press } = await open();
    await press("K", "down", "backspace", "esc", "ctrl-c");
    expect(posts.map((p) => p.body)).toEqual([{ key: "Down" }, { key: "BSpace" }, { key: "Escape" }, { key: "C-c" }]);
    expect(posts[0]!.path).toBe("/api/panes/rx%3Aa1b2c3/key");
    expect(app.quit).toBe(false);
    expect(app.mode.k).toBe("pane");
    expect(plain(renderApp(app).join("\n"))).toContain("Ctrl-G back");
  });

  test("Enter in a plain open pane goes to the pane, as e does, instead of doing nothing", async () => {
    const { app, posts, press } = await open();
    await press("enter", "e");
    expect(posts.map((p) => p.path)).toEqual(["/api/panes/rx%3Aa1b2c3/key", "/api/panes/rx%3Aa1b2c3/key"]);
    expect(posts.map((p) => p.body)).toEqual([{ key: "Enter" }, { key: "Enter" }]);
    expect(app.mode.k).toBe("pane");
    expect(app.quit).toBe(false);
  });

  test("a letter is refused with a pointer to typing, and Ctrl-G returns to plain pane keys where arrows scroll", async () => {
    const { app, posts, press } = await open();
    await press("K", "a");
    expect(posts).toEqual([]);
    expect(app.toast?.text).toContain("Ctrl-G");
    await press("ctrl-g", "down");
    expect(posts).toEqual([]);
    await press("ctrl-c");
    expect(app.quit).toBe(true);
  });
});
