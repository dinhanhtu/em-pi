import { describe, expect, test } from "bun:test";
import type { GitRepo, Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { syncFor } from "../tui/git-sync.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: "api work", cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;
const repo = (over: Partial<GitRepo> = {}) => ({ root: "/p/src", name: "src", branch: "main", head: "abc1234", upstream: "origin/main", ahead: 1, behind: 2, files: [], remotes: [], ...over }) as GitRepo;

describe("which sync a key asks for", () => {
  test("pull and push ask first and name the branch; fetch runs at once", () => {
    expect(syncFor("p", repo())?.ask).toContain("Pull origin/main into main?");
    expect(syncFor("P", repo({ upstream: null }))?.ask).toContain("Push main to origin?");
    expect(syncFor("f", repo())).toEqual({ body: { action: "fetch" } });
  });

  test("a detached HEAD has nothing to pull or push, and other keys are not syncs", () => {
    expect(syncFor("p", repo({ branch: null }))).toBeNull();
    expect(syncFor("P", null)).toBeNull();
    expect(syncFor("x", repo())).toBeNull();
  });
});

describe("p, P and f on an open pane's Git screen", () => {
  function setup(refuse?: string) {
    const posts: unknown[] = [];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      if (path === "/api/panes") return [pane];
      if (path.includes("/screen")) return { lines: "raw screen line" };
      if (path.endsWith("/git")) return { repo: repo() };
      return { gates: [], runs: [] };
    }) as typeof api.get;
    api.post = (async (_path: string, body: { action: string }) => {
      posts.push(body);
      if (refuse) throw new Error(refuse);
      return { ok: true, message: { pull: "Pulled 2 commits.", push: "Pushed 1 commit to origin/main.", fetch: "Fetched." }[body.action] };
    }) as typeof api.post;
    const app = new App(api, () => ({ w: 80, h: 24 }), () => {});
    const press = async (...keys: string[]) => {
      for (const k of keys) {
        app.key(k);
        const { promise, resolve } = Promise.withResolvers<void>();
        setImmediate(resolve);
        await promise;
      }
    };
    return { app, posts, press };
  }
  const screen = (app: App) => plain(renderApp(app).join("\n"));

  test("p sends nothing until y, then says what the server did", async () => {
    const { app, posts, press } = setup();
    await app.poll();
    await press("enter", "b", "p");
    expect(screen(app)).toContain("Pull origin/main into main?");
    expect(posts).toEqual([]);
    await press("y");
    expect(posts).toEqual([{ action: "pull" }]);
    expect(screen(app)).toContain("Pulled 2 commits.");
  });

  test("n drops a push, and f fetches without asking", async () => {
    const { app, posts, press } = setup();
    await app.poll();
    await press("enter", "b", "P", "n");
    expect(posts).toEqual([]);
    expect(app.mode.k).toBe("git");
    await press("f");
    expect(posts).toEqual([{ action: "fetch" }]);
    expect(screen(app)).toContain("Fetched.");
  });

  test("git's refusal is shown as it is and the screen stays", async () => {
    const { app, press } = setup("Pull failed: not possible to fast-forward.");
    await app.poll();
    await press("enter", "b", "p", "y");
    expect(screen(app)).toContain("not possible to fast-forward");
    expect(app.mode.k).toBe("git");
  });
});
