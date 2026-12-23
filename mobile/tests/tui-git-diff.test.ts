import { describe, expect, test } from "bun:test";
import type { GitRepo, Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { diffLines, followLine, moveGitSel } from "../tui/git-diff.ts";
import { gitRows } from "../tui/git.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: "api work", cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;
const files: GitRepo["files"] = [
  { path: "src/x.ts", index: "U", worktree: "U", conflict: true },
  { path: "a.ts", index: "A", worktree: "." },
  { path: "b.ts", index: "M", worktree: "M" },
  { path: "new file.ts", index: "?", worktree: "?", untracked: true },
];
const repo = (f = files): GitRepo => ({ root: "/p/src", name: "src", branch: "main", head: "abc1234", upstream: null, ahead: 0, behind: 0, files: f, remotes: [] });

describe("choosing a file on the Git screen", () => {
  test("each file row is a pick; only the Staged rows read against the index, a file on both sides has a pick under each", () => {
    const { lines, picks } = gitRows(repo(), 60);
    expect(picks.map((p) => [p.path, p.staged])).toEqual([["src/x.ts", false], ["a.ts", true], ["b.ts", true], ["b.ts", false], ["new file.ts", false]]);
    expect(picks.map((p) => plain(lines[p.line]!).trim().split(" ").slice(1).join(" "))).toEqual(["src/x.ts", "a.ts", "b.ts", "b.ts", "new file.ts"]);
  });

  test("the cursor stops at both ends, and the first file brings the branch lines back into view", () => {
    expect(moveGitSel(0, 3, "up", 10)).toBe(0);
    expect(moveGitSel(2, 3, "down", 10)).toBe(2);
    expect(moveGitSel(0, 30, "pgdn", 10)).toBe(10);
    expect(moveGitSel(5, 30, "G", 10)).toBe(29);
    expect(moveGitSel(5, 30, "x", 10)).toBeNull();
    expect(followLine(5, 5, 4, 10)).toBe(0); // the first file sits under four lines of header
    expect(followLine(20, 5, 4, 10)).toBe(11); // below the window: the file becomes its last row
    expect(followLine(6, 5, 10, 10)).toBe(6); // above it: the file becomes its first row
    expect(followLine(12, 5, 4, 10)).toBe(4); // already in view: nothing moves
  });
});

describe("a file's diff", () => {
  test("added, removed and hunk lines are coloured apart and the file headers are not taken for changes", () => {
    const out = diffLines({ path: "a.ts", staged: false, diff: "--- a/a.ts\n+++ b/a.ts\n@@ -1 +1 @@\n-old\n+new\n ctx\n", truncated: true }, 40);
    expect(out.map(plain)).toEqual(["--- a/a.ts", "+++ b/a.ts", "@@ -1 +1 @@", "-old", "+new", " ctx", "… cut here; the rest is in the terminal."]);
    expect(out[0]).not.toBe(out[3]); // a header is not coloured as a removal
    expect(out[3]).toContain("\x1b[");
    expect(out[3]).not.toBe(out[4]);
    expect(diffLines({ path: "a.ts", staged: false, diff: "", truncated: false }, 40).map(plain)).toEqual(["No textual changes."]);
  });
});

describe("Enter on a file in an open pane's Git screen", () => {
  function setup() {
    const calls: string[] = [];
    let diff = "@@ -1 +1 @@\n-old\n+new\n";
    let fail = false;
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      calls.push(path);
      if (path === "/api/panes") return [pane];
      if (path.includes("/screen")) return { lines: "raw screen line" };
      if (path.endsWith("/git")) return { repo: repo() };
      if (path.includes("/git/diff")) {
        if (fail) throw new Error("That file has no changes any more.");
        return { diff, truncated: false };
      }
      return { gates: [], runs: [] };
    }) as typeof api.get;
    const app = new App(api, () => ({ w: 80, h: 24 }), () => {});
    const press = async (...keys: string[]) => {
      for (const k of keys) {
        app.key(k);
        const { promise, resolve } = Promise.withResolvers<void>();
        setImmediate(resolve);
        await promise;
      }
    };
    return { app, calls, press, edit: (d: string) => (diff = d), failNext: () => (fail = true) };
  }
  const screen = (app: App) => plain(renderApp(app).join("\n"));

  test("it reads the diff of the chosen row from the phone's route, shows it, and q returns to the same row", async () => {
    const { app, calls, press } = setup();
    await app.poll();
    await press("enter", "b");
    expect(screen(app)).toContain("Enter diff");
    await press("down", "down", "enter"); // x.ts, a.ts, then b.ts under Staged
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/git/diff?path=b.ts&staged=1");
    expect(app.mode.k).toBe("diff");
    expect(screen(app)).toContain("b.ts · staged");
    expect(screen(app)).toContain("+new");
    await press("q");
    expect(app.mode.k).toBe("git");
    expect(screen(app)).toContain("api work · git");
    await press("down", "enter"); // the Changes row of the same file
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/git/diff?path=b.ts&staged=0");
    expect(screen(app)).toContain("b.ts · changes");
  });

  test("r reads the diff again, and a file that no longer has changes says so and stays on the list", async () => {
    const { app, press, edit, failNext } = setup();
    await app.poll();
    await press("enter", "b", "enter");
    expect(screen(app)).toContain("-old");
    edit("@@ -1 +1 @@\n-old\n+newer\n");
    await press("r");
    expect(screen(app)).toContain("+newer");
    await press("q");
    failNext();
    await press("down", "enter");
    expect(app.mode.k).toBe("git");
  });
});
