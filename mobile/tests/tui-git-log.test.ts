import { describe, expect, test } from "bun:test";
import type { GitCommit, GitCommitDetail, GitRepo, Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { commitPath, commitRows, logKey, logLines, logPath } from "../tui/git-log.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: "api work", cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;
const repo: GitRepo = { root: "/p/src", name: "src", branch: "main", head: "abc1234", upstream: null, ahead: 0, behind: 0, files: [], remotes: [] };
const commit = (n: number, extra: Partial<GitCommit> = {}): GitCommit => ({
  hash: `h${n}`.padEnd(40, "0"), short: `h${n}`.padEnd(7, "0"), author: "Ana", date: "2020-01-02T03:04:05Z", refs: [], subject: `change ${n}`, ...extra,
});
const detail: GitCommitDetail = {
  ...commit(1, { refs: ["main"] }),
  body: "Why this changed.\n\nSecond paragraph.",
  files: [{ path: "src/a.ts", status: "M" }, { path: "src/new.ts", from: "src/old.ts", status: "R100" }],
};

describe("the commit log's rows and keys", () => {
  test("a commit takes two rows, and the window follows the cursor", () => {
    const s = { commits: Array.from({ length: 10 }, (_, i) => commit(i)), more: false, sel: 8 };
    const out = logLines(s, 6, 60, Date.parse("2020-01-02T05:04:05Z")).map(plain);
    expect(out).toHaveLength(6);
    expect(out.join("\n")).toContain("change 8");
    expect(out.join("\n")).not.toContain("change 0");
    expect(logLines({ ...s, commits: [] }, 6, 60).map(plain)).toEqual(["  No commits here yet."]);
  });

  test("o asks for an older page only while the server has more, and the cursor stops at both ends", () => {
    const s = { commits: [commit(1), commit(2)], more: false, sel: 0 };
    expect(logKey(s, "o", 5)).toBeNull();
    expect(logKey({ ...s, more: true }, "o", 5)).toBe("older");
    expect(logKey(s, "up", 5)).toBeNull();
    expect(s.sel).toBe(0);
    logKey(s, "G", 5);
    expect(s.sel).toBe(1);
    logKey(s, "down", 5);
    expect(s.sel).toBe(1);
    expect(logKey({ ...s, commits: [] }, "enter", 5)).toBeNull();
  });

  test("a commit shows its message, then each file with its status, and a renamed file says where it came from", () => {
    const { lines, picks } = commitRows(detail, 60, Date.parse("2020-01-02T05:04:05Z"));
    const text = lines.map(plain);
    expect(text[0]).toBe("change 1");
    expect(text[1]).toBe("h100000 · Ana · 2h ago · main");
    expect(text).toContain("Second paragraph.");
    expect(text).toContain("2 files changed");
    expect(picks.map((p) => text[p])).toEqual(["  M src/a.ts modified", "  R src/new.ts ← src/old.ts renamed"]);
  });

  test("the routes carry the page and the hash and path as the server reads them", () => {
    expect(logPath("rx:a", 30)).toBe("/api/panes/rx%3Aa/git/log?skip=30&limit=30");
    expect(commitPath("rx:a", "abc", "a b.ts")).toBe("/api/panes/rx%3Aa/git/commit?hash=abc&path=a%20b.ts");
  });
});

describe("l on the Git screen of an open pane", () => {
  function setup() {
    const calls: string[] = [];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      calls.push(path);
      if (path === "/api/panes") return [pane];
      if (path.includes("/screen")) return { lines: "raw screen line" };
      if (path.endsWith("/git")) return { repo };
      if (path.includes("/git/log?skip=0")) return { commits: [commit(1), commit(2)], more: true };
      if (path.includes("/git/log?skip=2")) return { commits: [commit(3)], more: false };
      if (path.includes("/git/commit") && path.includes("&path=")) return { diff: "@@ -1 +1 @@\n-old\n+new\n", truncated: false };
      if (path.includes("/git/commit")) return { commit: detail };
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
    return { app, calls, press };
  }
  const screen = (app: App) => plain(renderApp(app).join("\n"));

  test("it lists the commits, opens one with its files, shows a file's diff in that commit, and q steps back one level at a time", async () => {
    const { app, calls, press } = setup();
    await app.poll();
    await press("enter", "b", "l");
    expect(app.mode.k).toBe("gitlog");
    expect(screen(app)).toContain("change 2");
    expect(screen(app)).toContain("o older");
    await press("enter");
    expect(calls.at(-1)).toBe(`/api/panes/rx%3Aa1b2c3/git/commit?hash=${commit(1).hash}`);
    expect(screen(app)).toContain("Why this changed.");
    await press("down", "enter");
    expect(calls.at(-1)).toBe(`/api/panes/rx%3Aa1b2c3/git/commit?hash=${commit(1).hash}&path=src%2Fnew.ts`);
    expect(screen(app)).toContain("src/new.ts · h100000");
    expect(screen(app)).toContain("+new");
    await press("q");
    expect(app.mode.k).toBe("commit");
    await press("q");
    expect(app.mode.k).toBe("gitlog");
    await press("q");
    expect(app.mode.k).toBe("git");
  });

  test("o appends the next older page and stops offering it when the log ends", async () => {
    const { app, press } = setup();
    await app.poll();
    await press("enter", "b", "l", "o");
    expect(screen(app)).toContain("change 3");
    expect(screen(app)).toContain("change 1");
    expect(screen(app)).not.toContain("o older");
  });
});
