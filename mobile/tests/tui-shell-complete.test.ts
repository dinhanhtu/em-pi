import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { finishCommand } from "../tui/shell-complete.ts";

const pane = (paneId: string, agent: Pane["agent"]): Pane => ({ paneId, agent, name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;

async function setup(p: Pane, history: string[] | Error) {
  const reads: string[] = [];
  const posts: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => {
    if (path.startsWith("/api/console/history")) {
      reads.push(path);
      if (history instanceof Error) throw history;
      return { commands: history };
    }
    return path === "/api/panes" ? [p] : path.includes("/screen") ? { lines: "" } : { gates: [], runs: [] };
  }) as typeof api.get;
  api.post = (async (path: string, body?: unknown) => (posts.push({ path, body }), { ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 120, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  await app.poll();
  app.showAll = true;
  await press("enter");
  const typing = () => (app.mode.k === "pane" ? app.mode.typing : undefined);
  return { app, reads, posts, press, typing };
}

describe("Tab in a shell pane's command box", () => {
  test("finishes the line from the host's zsh history, and Enter then runs the finished command", async () => {
    const { reads, posts, press, typing } = await setup(pane("rx:a1b2c3", null), ["git pull --rebase"]);
    await press("i", ..."git p".split(""), "tab");
    expect(reads).toEqual(["/api/console/history?prefix=git%20p&limit=1"]);
    expect(typing()).toBe("git pull --rebase");
    await press("enter");
    expect(posts).toEqual([{ path: "/api/panes/rx%3Aa1b2c3/termkey", body: { line: "git pull --rebase" } }]);
  });

  test("a command run from this client comes before the host's history, without asking it", async () => {
    const { reads, press, typing } = await setup(pane("rx:a1b2c3", null), ["git push"]);
    await press("i", ..."git status".split(""), "enter", "i", ..."git s".split(""), "tab");
    expect(typing()).toBe("git status");
    expect(reads).toEqual([]);
  });

  test("a line nothing continues stays as typed, with a note", async () => {
    const { app, press, typing } = await setup(pane("rx:a1b2c3", null), []);
    await press("i", "z", "tab");
    expect(typing()).toBe("z");
    expect(app.toast).toEqual({ text: "No earlier command continues this line.", bad: true });
  });

  test("a failed history read leaves the line and says only why it failed", async () => {
    const { app, press, typing } = await setup(pane("rx:a1b2c3", null), new Error("History is unavailable."));
    await press("i", "z", "tab");
    expect(typing()).toBe("z");
    expect(app.toast).toEqual({ text: "History is unavailable.", bad: true });
  });

  test("an agent pane's box does not read the shell history", async () => {
    const { reads, press } = await setup(pane("rx:a1b2c3", "omp"), ["git push"]);
    await press("i", "g", "tab");
    expect(reads).toEqual([]);
  });
});

describe("finishCommand", () => {
  test("an empty line is left alone, with no read", async () => {
    let reads = 0;
    expect(await finishCommand("", ["ls"], async () => (reads++, ["ls"]))).toEqual({ text: "" });
    expect(reads).toBe(0);
  });
});
