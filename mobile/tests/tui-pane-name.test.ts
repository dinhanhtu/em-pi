import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

function fakeApi() {
  let name: string | null = "web";
  const posts: string[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) =>
    path === "/api/panes" ? [{ paneId: "rx:a1b2c3", agent: null, name, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane]
    : path.includes("/screen") ? { lines: "$ ls" }
    : { gates: [], runs: [] }) as typeof api.get;
  api.post = (async (path: string, body?: { name?: string }) => {
    posts.push(`${path} ${JSON.stringify(body ?? {})}`);
    if (path.endsWith("/name")) name = body?.name?.trim() || null;
    return { id: "j1" };
  }) as typeof api.post;
  return { api, posts };
}

async function inShellPane() {
  const { api, posts } = fakeApi();
  const app = new App(api, () => ({ w: 100, h: 20 }), () => {});
  await app.poll();
  app.key("a"); // a block still at its shell prompt is listed only with all panes shown
  app.key("enter");
  await Bun.sleep(10);
  return { app, posts, screen: () => renderApp(app).map(plain).join("\n") };
}

describe("Naming a pane from inside it", () => {
  test("E starts from the current name, Enter saves it for the pane and the title follows", async () => {
    const { app, posts, screen } = await inShellPane();
    app.key("E");
    expect(screen()).toContain("Name: web");
    app.key("backspace");
    for (const c of "rk") app.key(c);
    app.key("enter");
    await Bun.sleep(30);
    expect(posts).toEqual(['/api/panes/rx%3Aa1b2c3/name {"name":"werk"}']);
    expect(screen()).toContain("▎ werk");
    expect(screen()).not.toContain("Name:");
  });

  test("Esc keeps the name and sends nothing; an empty name clears it", async () => {
    const { app, posts, screen } = await inShellPane();
    app.key("E");
    app.key("x");
    app.key("esc");
    await Bun.sleep(10);
    expect(posts).toEqual([]);
    expect(screen()).not.toContain("Name:");
    app.key("E");
    for (let i = 0; i < 3; i++) app.key("backspace");
    app.key("enter");
    await Bun.sleep(30);
    expect(posts).toEqual(['/api/panes/rx%3Aa1b2c3/name {"name":""}']);
    expect(screen()).toContain("▎ em-pi");
  });
});
