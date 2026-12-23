import { describe, expect, test } from "bun:test";
import type { GitRepo, Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { messageKey, moveAll, moveFile, stagedCount } from "../tui/git-stage.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: "api work", cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;
type File = GitRepo["files"][number];
const edited: File = { path: "a.ts", index: ".", worktree: "M" };
const staged: File = { path: "a.ts", index: "M", worktree: "." };

describe("moving files on the Git screen", () => {
  test("s unstages a staged file and stages any other; a and u are the whole tree", () => {
    expect(moveFile({ path: "a.ts", staged: true, line: 1 }).body).toEqual({ action: "unstage", paths: ["a.ts"] });
    expect(moveFile({ path: "a.ts", staged: false, line: 1 }).body).toEqual({ action: "stage", paths: ["a.ts"] });
    expect(moveAll("a")?.body).toEqual({ action: "stage-all" });
    expect(moveAll("u")?.body).toEqual({ action: "unstage-all" });
    expect(moveAll("x")).toBeNull();
  });

  test("a commit message takes typed text, ignores an empty Enter and a key name that is not a character", () => {
    expect(messageKey("fi", "x")).toEqual({ text: "fix", step: "typing" });
    expect(messageKey("  ", "enter").step).toBe("typing");
    expect(messageKey("fix", "enter").step).toBe("send");
    expect(messageKey("fix", "backspace").text).toBe("fi");
    expect(messageKey("fix", "left").text).toBe("fix");
    expect(messageKey("fix", "esc").step).toBe("cancel");
  });

  test("only staged files count toward a commit", () => {
    const repo = (files: File[]) => ({ files }) as GitRepo;
    expect(stagedCount(repo([edited, { path: "n.ts", index: "?", worktree: "?", untracked: true }]))).toBe(0);
    expect(stagedCount(repo([staged, edited]))).toBe(1);
    expect(stagedCount(null)).toBe(0);
  });
});

describe("s, a, u and c on an open pane's Git screen", () => {
  function setup(commitFails?: string) {
    const posts: unknown[] = [];
    let files: File[] = [edited, { path: "b.ts", index: "?", worktree: "?", untracked: true }];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      if (path === "/api/panes") return [pane];
      if (path.includes("/screen")) return { lines: "raw screen line" };
      if (path.endsWith("/git")) return { repo: { root: "/p/src", name: "src", branch: "main", head: "abc1234", upstream: null, ahead: 0, behind: 0, files, remotes: [] } as GitRepo };
      return { gates: [], runs: [] };
    }) as typeof api.get;
    api.post = (async (_path: string, body: { action: string; paths?: string[]; message?: string }) => {
      posts.push(body);
      if (body.action === "stage") files = files.map((f) => (body.paths!.includes(f.path) ? { ...f, index: "M", worktree: ".", untracked: false } : f));
      if (body.action === "unstage-all") files = files.map((f) => ({ ...f, index: ".", worktree: "M" }));
      if (body.action === "commit") {
        if (commitFails) throw new Error(commitFails);
        files = files.filter((f) => f.index === ".");
        return { ok: true, commit: "9f8e7d6" };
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

  test("s stages the chosen file and the screen shows it under Staged", async () => {
    const { app, posts, press } = setup();
    await app.poll();
    await press("enter", "b", "G"); // the last file: the untracked b.ts
    await press("s");
    expect(posts).toEqual([{ action: "stage", paths: ["b.ts"] }]);
    expect(screen(app)).toContain("Staged b.ts.");
    expect(screen(app)).toMatch(/Staged \(1\)\n\s+\S b\.ts/);
  });

  test("c needs something staged, types a message and Enter commits it", async () => {
    const { app, posts, press } = setup();
    await app.poll();
    await press("enter", "b", "c");
    expect(posts).toEqual([]);
    expect(screen(app)).toContain("Nothing is staged");
    await press("s", "c", "f", "i", "x");
    expect(screen(app)).toContain("commit message: fix");
    await press("esc");
    expect(screen(app)).not.toContain("commit message");
    await press("c", "h", "i", "enter");
    expect(posts.at(-1)).toEqual({ action: "commit", message: "hi" });
    expect(screen(app)).toContain("Committed 9f8e7d6.");
    expect(screen(app)).not.toContain("commit message");
  });

  test("a refused commit keeps the typed message for another try", async () => {
    const { app, press } = setup("Author identity unknown.");
    await app.poll();
    await press("enter", "b", "s", "c", "o", "k", "enter");
    expect(screen(app)).toContain("Author identity unknown.");
    expect(screen(app)).toContain("commit message: ok");
  });

  test("u unstages everything and q still leaves the screen outside the message box", async () => {
    const { app, posts, press } = setup();
    await app.poll();
    await press("enter", "b", "s", "u");
    expect(posts.at(-1)).toEqual({ action: "unstage-all" });
    await press("q");
    expect(app.mode.k).toBe("pane");
  });
});
