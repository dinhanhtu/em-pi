import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { paneKeyBody } from "../tui/pane-keys.ts";
import { termKey } from "../term-keys.ts";

const shellPane = { paneId: "rx:a1b2c3", agent: null, name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;
const agentPane = { ...shellPane, agent: "omp" } as Pane;

async function open(pane: Pane) {
  const posts: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [pane] : path.includes("/screen") ? { lines: "$ " } : path.endsWith("/approval") ? { approval: null } : path.endsWith("/ask") ? { ask: null } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body: unknown) => (posts.push({ path, body }), { ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 100, h: 20 }), () => {});
  await app.poll();
  app.showAll = true;
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  await press("enter");
  return { app, posts, press };
}

describe("Keys mode at a shell prompt", () => {
  test("punctuation goes to a rex shell as the text the phone's symbol keys send, and the server takes every one of them", async () => {
    const { posts, press } = await open(shellPane);
    await press("K", "/", "|", "-", "~");
    expect(posts.map((p) => p.body)).toEqual([{ text: "/" }, { text: "|" }, { text: "-" }, { text: "~" }]);
    expect(posts[0]!.path).toBe("/api/panes/rx%3Aa1b2c3/termkey");
    for (const p of posts) expect(termKey(p.body as { text: string })).toEqual({ literal: (p.body as { text: string }).text });
  });

  test("named keys keep their key form, letters stay refused, and an agent pane's key route takes no symbols", async () => {
    expect(paneKeyBody("up", true)).toEqual({ key: "Up" });
    expect(paneKeyBody("enter", true)).toEqual({ key: "Enter" });
    expect(paneKeyBody("a", true)).toBeNull();
    expect(paneKeyBody("/", false)).toBeNull();
    const { app, posts, press } = await open(agentPane);
    await press("K", "/");
    expect(posts).toEqual([]);
    expect(app.toast?.text).toContain("Ctrl-G");
  });
});
