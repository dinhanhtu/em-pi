import { describe, expect, test } from "bun:test";
import type { GitRepo, Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { gitRows } from "../tui/git.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: "api work", cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;
type File = GitRepo["files"][number];

const filesFixture: File[] = [
  { path: "src/app.ts", index: "M", worktree: "." },
  { path: "src/routes.ts", index: ".", worktree: "M" },
  { path: "docs/new.md", index: "?", worktree: "?", untracked: true },
  { path: "src/new-name.ts", from: "src/old-name.ts", index: "R", worktree: "." },
];

const makeRepo = (files: File[]): GitRepo => ({
  root: "/w/em-pi",
  name: "em-pi",
  branch: "main",
  head: "abc1234",
  upstream: null,
  ahead: 0,
  behind: 0,
  files,
  remotes: [],
});

describe("gitRows filtering", () => {
  test("narrows files by path, previous name, and status word using filterGitFiles", () => {
    const repo = makeRepo(filesFixture);
    expect(gitRows(repo, 80, "routes").picks.map((p) => p.path)).toEqual(["src/routes.ts"]);
    expect(gitRows(repo, 80, "old-name").picks.map((p) => p.path)).toEqual(["src/new-name.ts"]);
    expect(gitRows(repo, 80, "untracked").picks.map((p) => p.path)).toEqual(["docs/new.md"]);
  });

  test("shows a clear message when no changed files match, and keeps empty-tree message when clean", () => {
    const noMatch = plain(gitRows(makeRepo(filesFixture), 80, "nomatch").lines.join("\n"));
    expect(noMatch).toContain("No changed files match.");
    const clean = plain(gitRows(makeRepo([]), 80, "anything").lines.join("\n"));
    expect(clean).toContain("Nothing to commit, working tree clean.");
  });
});

describe("/ filter on an rx: pane's Git screen", () => {
  function setup() {
    const posts: unknown[] = [];
    let files = [...filesFixture];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      if (path === "/api/panes") return [pane];
      if (path.includes("/screen")) return { lines: "raw screen line" };
      if (path.endsWith("/git/diff?path=src%2Froutes.ts")) return { diff: "@@ -1 +1 @@\n-old\n+new", truncated: false };
      if (path.endsWith("/git")) return { repo: makeRepo(files) };
      return { gates: [], runs: [] };
    }) as typeof api.get;
    api.post = (async (_path: string, body: { action: string; paths?: string[] }) => {
      posts.push(body);
      if (body.action === "stage") {
        files = files.map((f) => (body.paths!.includes(f.path) ? { ...f, index: "M", worktree: ".", untracked: false } : f));
      }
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
    return { app, posts, press };
  }
  const screen = (app: App) => plain(renderApp(app).join("\n"));

  test("/ filters the list, Enter keeps it, s stages and Enter opens diff of the filtered file", async () => {
    const { app, posts, press } = setup();
    await app.poll();
    await press("enter", "b", "/", "r", "o", "u", "t", "e", "s");
    const filtered = screen(app);
    expect(filtered).toContain("/ routes");
    expect(filtered).toContain("src/routes.ts");
    expect(filtered).not.toContain("src/app.ts");
    expect(filtered).not.toContain("docs/new.md");

    await press("enter"); // keep filter
    expect(app.mode.k).toBe("git");
    expect(screen(app)).toContain("src/routes.ts");
    expect(screen(app)).not.toContain("src/app.ts");

    await press("enter"); // open diff of filtered file
    expect(app.mode.k).toBe("diff");
    expect(screen(app)).toContain("src/routes.ts");
    await press("q");
    expect(app.mode.k).toBe("git");

    await press("s"); // stage the filtered file
    expect(posts).toEqual([{ action: "stage", paths: ["src/routes.ts"] }]);
  });

  test("Esc clears an active filter before leaving the Git screen", async () => {
    const { app, press } = setup();
    await app.poll();
    await press("enter", "b", "/", "a", "p", "p", "enter");
    expect(screen(app)).not.toContain("src/routes.ts");
    await press("esc"); // clears kept filter
    expect(app.mode.k).toBe("git");
    expect(screen(app)).toContain("src/routes.ts");
    await press("esc"); // now leaves Git screen
    expect(app.mode.k).toBe("pane");
  });
});
