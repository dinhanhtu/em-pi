import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { recallStep } from "../tui/shell-recent.ts";

const pane = (paneId: string, agent: Pane["agent"]): Pane => ({ paneId, agent, name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;

async function setup(p: Pane) {
  const posts: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [p] : path.includes("/screen") ? { lines: "" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body?: unknown) => (posts.push({ path, body }), { ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 120, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  await app.poll();
  app.showAll = true;
  await press("enter");
  const typing = () => (app.mode.k === "pane" ? app.mode.typing : undefined);
  const run = async (line: string) => press("i", ...line.split(""), "enter");
  return { app, posts, press, typing, run };
}

describe("↑ and ↓ in a shell pane's command box", () => {
  test("↑ walks back through the commands run here, newest first, and Enter runs the one shown", async () => {
    const { posts, press, typing, run } = await setup(pane("rx:a1b2c3", null));
    await run("ls");
    await run("git status");
    await press("i", "up");
    expect(typing()).toBe("git status");
    await press("up");
    expect(typing()).toBe("ls");
    await press("up");
    expect(typing()).toBe("ls"); // the oldest stays
    posts.length = 0;
    await press("enter");
    expect(posts).toEqual([{ path: "/api/panes/rx%3Aa1b2c3/termkey", body: { line: "ls" } }]);
  });

  test("↓ past the newest gives back what was being typed", async () => {
    const { press, typing, run } = await setup(pane("rx:a1b2c3", null));
    await run("ls");
    await press("i", "g", "i", "up");
    expect(typing()).toBe("ls");
    await press("down");
    expect(typing()).toBe("gi");
    await press("down");
    expect(typing()).toBe("gi");
  });

  test("a box opened later starts again from the newest command", async () => {
    const { press, typing, run } = await setup(pane("rx:a1b2c3", null));
    await run("ls");
    await run("pwd");
    await press("i", "up", "up", "ctrl-u", "esc");
    await press("i", "up");
    expect(typing()).toBe("pwd");
  });

  test("with nothing run yet the keys change nothing", async () => {
    const { press, typing } = await setup(pane("rx:a1b2c3", null));
    await press("i", "a", "up", "down");
    expect(typing()).toBe("a");
  });

  test("an agent pane's box does not recall shell commands", async () => {
    const { press, typing } = await setup(pane("rx:a1b2c3", "omp"));
    await press("i", "h", "i", "enter");
    await press("i", "up");
    expect(typing()).toBe("");
  });
});

describe("recallStep", () => {
  test("↓ with no walk started does nothing", () => {
    expect(recallStep(["ls"], undefined, "x", "down")).toBeNull();
  });
});
