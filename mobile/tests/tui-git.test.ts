import { describe, expect, test } from "bun:test";
import type { GitRepo, Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { gitLines } from "../tui/git.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: "api work", cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;
const repo = (files: GitRepo["files"], extra: Partial<GitRepo> = {}): GitRepo => ({
  root: "/p/src",
  name: "src",
  branch: "main",
  head: "abc1234",
  upstream: "origin/main",
  ahead: 2,
  behind: 1,
  files,
  remotes: [{ name: "origin", url: "git@github.com:u/src.git" }],
  ...extra,
});

describe("a pane's project as git sees it", () => {
  test("the branch against its upstream, where the repository is, and each group of files with the letter git prints", () => {
    const out = gitLines(
      repo([
        { path: "src/x.ts", index: "U", worktree: "U", conflict: true },
        { path: "a.ts", index: "A", worktree: "." },
        { path: "b.ts", index: "M", worktree: "M" }, // both sides: a row under each, as the phone lists it
        { path: "c.ts", index: ".", worktree: "M" },
        { path: "d.ts", from: "old-d.ts", index: ".", worktree: "R" },
        { path: "new.ts", index: "?", worktree: "?", untracked: true },
      ]),
      60,
    ).map(plain);
    expect(out).toEqual([
      "main · 2 ahead, 1 behind of origin/main",
      "src · /p/src",
      "origin: github.com/u/src",
      "",
      "Conflicts (1)",
      "  U src/x.ts",
      "Staged (2)",
      "  A a.ts",
      "  M b.ts",
      "Changes (3)",
      "  M b.ts",
      "  M c.ts",
      "  R old-d.ts → d.ts",
      "Untracked (1)",
      "  ? new.ts",
    ]);
    expect(out.some((l) => [...l].length > 60)).toBe(false);
  });

  test("a clean tree, a detached head and a pane outside a repository each say so", () => {
    const clean = gitLines(repo([], { ahead: 0, behind: 0, upstream: null }), 60).map(plain);
    expect(clean[0]).toBe("main"); // no upstream to count against
    expect(clean).toContain("Nothing to commit, working tree clean.");
    expect(clean).not.toContain("Changes (0)");
    expect(gitLines(repo([], { branch: null, upstream: null }), 60).map(plain)[0]).toBe("detached at abc1234");
    expect(gitLines(null, 60).map(plain)).toEqual(["This pane is not in a git repository."]);
  });
});

describe("b in an open pane", () => {
  function setup() {
    const calls: string[] = [];
    let state = repo([{ path: "c.ts", index: ".", worktree: "M" }]);
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      calls.push(path);
      if (path === "/api/panes") return [pane];
      if (path.includes("/screen")) return { lines: "raw screen line" };
      if (path.endsWith("/git")) return { repo: state };
      return { gates: [], runs: [] };
    }) as typeof api.get;
    const app = new App(api, () => ({ w: 80, h: 24 }), () => {});
    const press = async (...keys: string[]) => {
      // `key()` runs its handler off its own promise, and the fake API answers in microtasks: one event-loop turn settles it.
      for (const k of keys) {
        app.key(k);
        const { promise, resolve } = Promise.withResolvers<void>();
        setImmediate(resolve);
        await promise;
      }
    };
    return { app, calls, press, change: (next: GitRepo) => (state = next) };
  }

  test("it reads that pane's repository, reads it again on r, and q goes back to the screen as it is now", async () => {
    const { app, calls, press, change } = setup();
    await app.poll();
    await press("enter");
    const opened = app.mode;
    expect(opened.k).toBe("pane");
    expect(plain(renderApp(app).join("\n"))).toContain("b git");
    await press("b");
    expect(app.mode.k).toBe("git");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/git");
    let screen = plain(renderApp(app).join("\n"));
    expect(screen).toContain("api work · git");
    expect(screen).toContain("main · 2 ahead, 1 behind of origin/main");
    expect(screen).toContain("Changes (1)");
    expect(screen).toContain("  M c.ts");
    expect(screen).toContain("r read again");
    change(repo([{ path: "new.ts", index: "?", worktree: "?", untracked: true }], { branch: "feat/git", ahead: 0, behind: 0 }));
    await press("r");
    screen = plain(renderApp(app).join("\n"));
    expect(screen).toContain("feat/git");
    expect(screen).toContain("Untracked (1)");
    const screens = calls.filter((c) => c.includes("/screen")).length;
    await press("q");
    expect(app.mode).toBe(opened); // the same pane, so its scroll and find bar survive
    expect(calls.filter((c) => c.includes("/screen")).length).toBe(screens + 1); // and it shows what the agent did meanwhile
  });
});