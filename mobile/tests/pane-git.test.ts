import { describe, expect, test } from "bun:test";
import { paneGitReader, pickRemote } from "../pane-git.ts";
import type { GitStatus } from "../git-status.ts";
import { gitLabel } from "../web/src/logic.ts";

const status = (over: Partial<GitStatus> = {}): GitStatus => ({ branch: "main", head: "abc12345", upstream: null, ahead: 0, behind: 0, files: [], ...over });
const flush = () => new Promise((r) => setTimeout(r, 5));

describe("the branch of each pane's folder", () => {
  test("a folder is read in the background: null at first, the answer on the next poll, and not read again within the TTL", async () => {
    let reads = 0;
    const reader = paneGitReader(async () => (reads++, status({ files: [{ path: "a", index: "M", worktree: "." }] })), 60_000);
    expect(reader.of("/p")).toBeNull();
    await flush();
    expect(reader.of("/p")).toMatchObject({ branch: "main", changed: 1 });
    reader.of("/p");
    reader.of("/p");
    await flush();
    expect(reads).toBe(1);
  });

  test("the last commit's subject and author ride along; a read that fails leaves them null without hiding the branch", async () => {
    const ok = paneGitReader(async () => status(), 60_000, undefined, async () => ({ subject: "fix: the thing", author: "Ada", at: 1_700_000_000_000 }));
    const bad = paneGitReader(async () => status(), 60_000, undefined, async () => { throw new Error("x"); });
    ok.of("/p");
    bad.of("/p");
    await flush();
    expect(ok.of("/p")).toMatchObject({ branch: "main", subject: "fix: the thing", author: "Ada", at: 1_700_000_000_000 });
    expect(bad.of("/p")).toMatchObject({ branch: "main", subject: null, author: null, at: null });
  });

  test("a stale answer is shown while a new one is read, then replaced; two polls do not start two reads", async () => {
    let reads = 0;
    let release: () => void = () => {};
    const reader = paneGitReader(
      (_cwd) =>
        new Promise((res) => {
          const n = ++reads;
          release = () => res(status({ branch: `b${n}` }));
        }),
      0,
    );
    reader.of("/p");
    reader.of("/p"); // the first read is still going
    expect(reads).toBe(1);
    release();
    await flush();
    expect(reader.of("/p")?.branch).toBe("b1"); // stale, and a second read starts
    expect(reads).toBe(2);
    release();
    await flush();
    expect(reader.of("/p")?.branch).toBe("b2");
  });

  test("a folder that is no repository, or a read that throws, shows nothing; a folder no pane is in any more is forgotten", async () => {
    const reader = paneGitReader(async (cwd) => {
      if (cwd === "/boom") throw new Error("x");
      return cwd === "/plain" ? null : status();
    }, 60_000);
    for (const c of ["/plain", "/boom", "/repo"]) reader.of(c);
    await flush();
    expect([reader.of("/plain"), reader.of("/boom"), reader.of("/repo")?.branch]).toEqual([null, null, "main"]);
    reader.keepOnly(new Set(["/plain"]));
    expect(reader.of("/repo")).toBeNull(); // read afresh
  });
});

describe("gitLabel", () => {
  const g = (o: Partial<NonNullable<Parameters<typeof gitLabel>[0]>>) => ({ branch: "main", head: "abc12345", changed: 0, ahead: 0, behind: 0, ...o });
  test("shows the branch, then only what is not zero", () => {
    expect(gitLabel(g({}))).toBe("main");
    expect(gitLabel(g({ changed: 3, ahead: 2 }))).toBe("main · 3 changed · ↑2");
    expect(gitLabel(g({ ahead: 1, behind: 4 }))).toBe("main · ↑1 ↓4");
  });
  test("a detached HEAD shows its commit; no repository shows nothing", () => {
    expect(gitLabel(g({ branch: null }))).toBe("detached abc12345");
    expect(gitLabel(g({ branch: null, head: null }))).toBe("detached");
    expect(gitLabel(null)).toBeNull();
    expect(gitLabel(undefined)).toBeNull();
  });
});

describe("pane git remotes", () => {
  test("pickRemote matches the upstream remote prefix first, else falls back to origin or first", () => {
    const remotes = [
      { name: "fork", url: "git@github.com:me/repo.git" },
      { name: "origin", url: "https://github.com/org/repo.git" },
    ];
    expect(pickRemote(remotes, "fork/feat")?.name).toBe("fork");
    expect(pickRemote(remotes, null)?.name).toBe("origin");
    expect(pickRemote([remotes[0]!], null)?.name).toBe("fork");
    expect(pickRemote([], "origin/main")).toBeNull();
  });

  test("paneGitReader includes upstream and picked remote when readRemotes is supplied", async () => {
    const reader = paneGitReader(
      async () => status({ upstream: "fork/main", ahead: 1, behind: 2 }),
      60_000,
      async () => [
        { name: "origin", url: "https://github.com/org/repo.git" },
        { name: "fork", url: "git@github.com:me/repo.git" },
      ],
    );
    expect(reader.of("/p")).toBeNull();
    await flush();
    expect(reader.of("/p")).toMatchObject({
      branch: "main",
      upstream: "fork/main",
      ahead: 1,
      behind: 2,
      remote: { name: "fork", url: "git@github.com:me/repo.git" },
    });
  });
});
