import { describe, expect, test } from "bun:test";
import type { GitRepo, Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { branchLines, branchesKey, startBranches } from "../tui/git-branches.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: "api work", cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;
const branches = [
  { name: "main", current: true, upstream: "origin/main" },
  { name: "feature/x", current: false, upstream: null },
];

describe("the branch list", () => {
  test("the current branch is marked and a branch with an upstream shows it", () => {
    const rows = branchLines(startBranches(branches), 10, 60).map((l) => plain(l).trimEnd());
    expect(rows[0]).toContain("● main");
    expect(rows[0]).toContain("origin/main");
    expect(rows[1]).toContain("feature/x");
    expect(rows[1]).not.toContain("●");
  });

  test("Enter on the branch the pane is already on does nothing, and a typed name takes no spaces", () => {
    const s = startBranches(branches);
    expect(branchesKey(s, "enter")).toBeNull();
    expect(branchesKey(s, "j")).toBeNull();
    expect(branchesKey(s, "enter")).toBe("switch");
    expect(branchesKey(s, "n")).toBe("create");
    s.name = "";
    for (const k of ["a", " ", "b"]) branchesKey(s, k);
    expect(s.name).toBe("ab");
    expect(branchesKey(s, "esc")).toBe("cancel");
  });

  test("reading the list again keeps the cursor on the same branch", () => {
    const again = startBranches([{ name: "new", current: false, upstream: null }, ...branches], branches, 1);
    expect(again.sel).toBe(2);
  });
});

describe("B on an open pane's Git screen", () => {
  function setup(fail?: string) {
    const calls: string[] = [];
    const posts: unknown[] = [];
    let branch = "main";
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      calls.push(path);
      if (path === "/api/panes") return [pane];
      if (path.includes("/screen")) return { lines: "raw screen line" };
      if (path.endsWith("/git/branches")) return { branches };
      if (path.endsWith("/git")) return { repo: { root: "/p/src", name: "src", branch, head: "abc1234", upstream: null, ahead: 0, behind: 0, files: [], remotes: [] } as GitRepo };
      return { gates: [], runs: [] };
    }) as typeof api.get;
    api.post = (async (_path: string, body: { branch: string }) => {
      posts.push(body);
      if (fail) throw new Error(fail);
      branch = body.branch;
      return { ok: true };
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
    return { app, calls, posts, press };
  }
  const screen = (app: App) => plain(renderApp(app).join("\n"));

  test("Enter asks first, then switches and the Git screen shows the new branch", async () => {
    const { app, posts, press } = setup();
    await app.poll();
    await press("enter", "b", "B");
    expect(app.mode.k).toBe("branches");
    await press("j", "enter");
    expect(screen(app)).toContain("Switch to feature/x?");
    await press("n");
    expect(posts).toEqual([]);
    await press("enter", "y");
    expect(posts).toEqual([{ action: "switch", branch: "feature/x" }]);
    expect(app.mode.k).toBe("git");
    expect(screen(app)).toContain("Switched to feature/x.");
    expect(screen(app)).toContain("feature/x");
  });

  test("n types a new name, Enter creates it, and a refusal from git is shown with the list kept", async () => {
    const ok = setup();
    await ok.app.poll();
    await ok.press("enter", "b", "B", "n", "f", "i", "x");
    expect(screen(ok.app)).toContain("new branch: fix");
    await ok.press("enter");
    expect(ok.posts).toEqual([{ action: "create", branch: "fix" }]);
    expect(ok.app.mode.k).toBe("git");

    const bad = setup("Your changes would be overwritten.");
    await bad.app.poll();
    await bad.press("enter", "b", "B", "j", "enter", "y");
    expect(bad.app.mode.k).toBe("branches");
    expect(screen(bad.app)).toContain("Your changes would be overwritten.");
  });
});
