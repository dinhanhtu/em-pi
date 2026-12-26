import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { lineRefusal } from "../tui/shell-pane.ts";

const pane = (paneId: string, agent: Pane["agent"]): Pane => ({ paneId, agent, name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;

async function setup(p: Pane, failing = false) {
  const posts: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [p] : path.includes("/screen") ? { lines: "" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body?: unknown) => {
    posts.push({ path, body });
    if (failing) throw new Error("The pane's foreground program is not a shell.");
    return { ok: true };
  }) as typeof api.post;
  const app = new App(api, () => ({ w: 120, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  await app.poll();
  app.showAll = true;
  await press("enter");
  return { app, posts, press };
}

describe("Typing into a pane at a shell prompt", () => {
  test("a line typed in a rex block with no agent runs as a command, not as an agent message", async () => {
    const { posts, press } = await setup(pane("rx:a1b2c3", null));
    await press("i", ..."git pull".split(""), "enter");
    expect(posts).toEqual([{ path: "/api/panes/rx%3Aa1b2c3/termkey", body: { line: "git pull" } }]);
  });

  test("an agent pane still gets the message and the agent keys", async () => {
    const { posts, press } = await setup(pane("rx:a1b2c3", "omp"));
    await press("i", "h", "i", "enter", "c");
    expect(posts).toEqual([
      { path: "/api/panes/rx%3Aa1b2c3/send", body: { text: "hi" } },
      { path: "/api/panes/rx%3Aa1b2c3/key", body: { key: "C-c" } },
    ]);
  });

  test("c interrupts and keys mode presses keys on the terminal route", async () => {
    const { posts, press } = await setup(pane("rx:a1b2c3", null));
    await press("c", "K", "up", "ctrl-u");
    expect(posts).toEqual([
      { path: "/api/panes/rx%3Aa1b2c3/termkey", body: { key: "C-c" } },
      { path: "/api/panes/rx%3Aa1b2c3/termkey", body: { key: "Up" } },
      { path: "/api/panes/rx%3Aa1b2c3/termkey", body: { key: "C-u" } },
    ]);
  });

  test("a command the server would refuse stays in the box, with the reason", async () => {
    const { app, posts, press } = await setup(pane("rx:a1b2c3", null), true);
    await press("i", "l", "s", "enter");
    expect(posts).toHaveLength(1);
    expect(app.toast).toEqual({ text: "The pane's foreground program is not a shell.", bad: true });
    const m = app.mode;
    expect(m.k === "pane" && m.typing).toBe("ls");
  });

  test("a command is one line of at most 4000 characters, said before anything is sent", () => {
    expect(lineRefusal("git status")).toBeNull();
    expect(lineRefusal("echo a\necho b")).toContain("one line");
    expect(lineRefusal("a".repeat(4001))).toContain("4000");
    expect(lineRefusal("a".repeat(4000))).toBeNull();
  });
});
