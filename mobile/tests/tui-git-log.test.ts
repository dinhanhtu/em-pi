import { describe, expect, test } from "bun:test";
import type { GitCommit, GitCommitDetail, GitRepo, Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { commitPath, commitRows, logHint, logKey, logLines, logPath, startLog } from "../tui/git-log.ts";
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

describe("the commit log's date range", () => {
  test("d and u type the first and last day; Enter refuses what is not a calendar day or runs the range backwards, and typing again clears the refusal", () => {
    const s = startLog([commit(1)], false);
    logKey(s, "d", 5);
    for (const k of "2026-02-31") logKey(s, k, 5);
    expect(logKey(s, "enter", 5)).toBeNull();
    expect(s.typing?.error).toContain("date");
    expect(logHint(s)).toContain("2026-12-31");
    logKey(s, "backspace", 5);
    expect(s.typing?.error).toBeUndefined();
    logKey(s, "backspace", 5);
    for (const k of "18") logKey(s, k, 5);
    expect(logKey(s, "enter", 5)).toBe("search");
    expect(s.filter.since).toBe("2026-02-18");
    logKey(s, "u", 5);
    for (const k of "2026-01-05") logKey(s, k, 5);
    expect(logKey(s, "enter", 5)).toBeNull();
    expect(s.typing?.error).toContain("after");
    expect(s.filter.until).toBe("");
    for (let i = 0; i < 10; i++) logKey(s, "backspace", 5);
    for (const k of "2026-03-01") logKey(s, k, 5);
    expect(logKey(s, "enter", 5)).toBe("search");
    expect(logPath("rx:a", 0, s.filter)).toContain("since=2026-02-18&until=2026-03-01");
    expect(plain(logLines(s, 6, 60)[0]!)).toBe("from 2026-02-18 to 2026-03-01".padEnd(60));
  });

  test("d on a set day opens it for editing, and Enter on an empty box lifts that end of the range", () => {
    const s = startLog([commit(1)], false, { query: "", path: "", since: "2026-02-18", until: "" });
    logKey(s, "d", 5);
    expect(s.typing?.text).toBe("2026-02-18");
    for (let i = 0; i < 10; i++) logKey(s, "backspace", 5);
    expect(logKey(s, "enter", 5)).toBe("search");
    expect(s.filter.since).toBe("");
    expect(logKey(s, "esc", 5)).toBe("back");
  });
});

describe("the commit log's rows and keys", () => {
  test("a commit takes two rows, and the window follows the cursor", () => {
    const s = { ...startLog(Array.from({ length: 10 }, (_, i) => commit(i)), false), sel: 8 };
    const out = logLines(s, 6, 60, Date.parse("2020-01-02T05:04:05Z")).map(plain);
    expect(out).toHaveLength(6);
    expect(out.join("\n")).toContain("change 8");
    expect(out.join("\n")).not.toContain("change 0");
    expect(logLines({ ...s, commits: [] }, 6, 60).map(plain)).toEqual(["  No commits here yet."]);
  });

  test("o asks for an older page only while the server has more, and the cursor stops at both ends", () => {
    const s = startLog([commit(1), commit(2)], false);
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

  test("/ and f type words or a file, Enter sets the filter, Esc drops a typed box and then a set filter before q leaves", () => {
    const s = startLog([commit(1)], false);
    for (const k of ["/", "f", "i", "x", "backspace", "x", "enter"]) expect(logKey(s, k, 5)).toBe(k === "enter" ? "search" : null);
    expect(s.filter).toEqual({ query: "fix", path: "", since: "", until: "" });
    expect(logKey(s, "q", 5)).toBe("back");
    logKey(s, "f", 5);
    expect(s.typing).toEqual({ field: "path", text: "" });
    for (const k of "a b".split("")) logKey(s, k, 5);
    expect(logKey(s, "esc", 5)).toBeNull();
    expect(s.typing).toBeNull();
    expect(s.filter.path).toBe("");
    expect(logKey(s, "esc", 5)).toBe("search");
    expect(s.filter.query).toBe("");
    expect(logKey(s, "esc", 5)).toBe("back");
    logKey(s, "/", 5);
    expect(logKey(s, "q", 5)).toBeNull(); // typed into the box, not a way out
    expect(s.typing?.text).toBe("q");
  });

  test("the list says what it is narrowed to, and an empty result names it", () => {
    const s = { ...startLog([], false, { query: "fix", path: "src", since: "", until: "" }) };
    const out = logLines(s, 6, 60).map(plain);
    expect(out[0]!.trim()).toBe("/fix file src");
    expect(out[1]!.trim()).toBe("No commits match “fix”, in src.");
    const typing = { ...startLog([commit(1)], false), typing: { field: "path" as const, text: "sr" } };
    expect(logLines(typing, 6, 60).map(plain)[0]!.trim()).toBe("file sr▌");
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
    expect(logPath("rx:a", 0, { query: " fix bug ", path: "src/a.ts", since: "", until: "" })).toBe("/api/panes/rx%3Aa/git/log?skip=0&limit=30&q=fix+bug&path=src%2Fa.ts");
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
      if (path.includes("/git/log?skip=0&limit=30&q=two")) return { commits: [commit(2)], more: false };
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

  test("a typed filter reads the log again from the newest commit, o and r keep it, and Esc brings the full log back", async () => {
    const { app, calls, press } = setup();
    await app.poll();
    await press("enter", "b", "l", "down", "/", "t", "w", "o");
    expect(screen(app)).toContain("/two▌");
    await press("enter");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/git/log?skip=0&limit=30&q=two");
    expect(screen(app)).toContain("change 2");
    expect(screen(app)).not.toContain("change 1");
    expect(screen(app)).toContain("Esc clear");
    await press("r");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/git/log?skip=0&limit=30&q=two");
    await press("esc");
    expect(calls.at(-1)).toBe("/api/panes/rx%3Aa1b2c3/git/log?skip=0&limit=30");
    expect(screen(app)).toContain("change 1");
    expect(app.mode.k).toBe("gitlog");
  });

  test("a failed search leaves the list and its filter as they were", async () => {
    const { app, press } = setup();
    await app.poll();
    await press("enter", "b", "l");
    const get = app.api.get;
    app.api.get = (async (path: string) => {
      if (path.includes("&q=")) throw new Error("down");
      return get.call(app.api, path);
    }) as typeof get;
    await press("/", "x", "enter");
    const m = app.mode as unknown as { filter: { query: string }; commits: unknown[] };
    expect(m.filter.query).toBe("");
    expect(m.commits).toHaveLength(2);
  });
});
