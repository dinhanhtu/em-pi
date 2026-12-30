import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

function fakeApi(name: string | null) {
  const posts: string[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) =>
    path === "/api/panes" ? [{ paneId: "rx:a1b2c3", agent: "omp", name, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane]
    : path.startsWith("/api/steward/") ? { state: "done", text: "Idle." }
    : path.includes("/screen") ? { lines: "" }
    : { gates: [], runs: [] }) as typeof api.get;
  api.post = (async (path: string, body?: { name?: string }) => {
    posts.push(`${path} ${JSON.stringify(body ?? {})}`);
    if (path.endsWith("/name")) name = body?.name?.trim() || null;
    return { id: "j1" };
  }) as typeof api.post;
  return { api, posts };
}

async function onSteward(name: string | null) {
  const { api, posts } = fakeApi(name);
  const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
  await app.poll();
  app.key("enter");
  await Bun.sleep(10);
  app.key("w");
  await Bun.sleep(1200);
  return { app, posts, screen: () => renderApp(app).map(plain).join("\n") };
}

describe("Naming a rex pane from its steward screen", () => {
  test("n starts from the current name, Enter saves it for the pane, and Esc back shows it in the title", async () => {
    const { app, posts, screen } = await onSteward("api");
    expect(screen()).toContain("n name it");
    app.key("n");
    expect(screen()).toContain("Name: api");
    app.key("backspace");
    for (const c of "web") app.key(c);
    app.key("enter");
    await Bun.sleep(30);
    expect(posts).toContain('/api/panes/rx%3Aa1b2c3/name {"name":"apweb"}');
    expect(screen()).toContain("▎ apweb · steward");
    app.key("esc");
    await Bun.sleep(30);
    expect(screen()).toContain("apweb");
  });

  test("an emptied name clears it and falls back to the project folder; Esc posts nothing", async () => {
    const { app, posts, screen } = await onSteward("api");
    app.key("n");
    app.key("esc");
    expect(posts.filter((p) => p.includes("/name"))).toEqual([]);
    expect(screen()).not.toContain("Name:");
    app.key("n");
    for (let i = 0; i < 3; i++) app.key("backspace");
    app.key("enter");
    await Bun.sleep(30);
    expect(posts).toContain('/api/panes/rx%3Aa1b2c3/name {"name":""}');
    expect(screen()).toContain("▎ em-pi · steward");
  });
});
