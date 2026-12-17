import { describe, expect, test } from "bun:test";
import { authorLine, branchLine, filterBranches, filterGitFiles, gitChipText, gitChipTitle, gitSections, remoteSummary, remoteUrls, shortRemoteUrl } from "../web/src/git.ts";

const f = (path: string, index: string, worktree: string, extra = {}) => ({ path, index, worktree, ...extra });

describe("git view", () => {
  test("a file edited after staging is listed on both sides; untracked and conflicts stand alone", () => {
    const s = gitSections([f("both", "M", "M"), f("staged", "A", "."), f("loose", ".", "M"), f("new", ".", "?", { untracked: true }), f("clash", "U", "U", { conflict: true })]);
    expect(s.staged.map((x) => x.path)).toEqual(["both", "staged"]);
    expect(s.changes.map((x) => x.path)).toEqual(["both", "loose"]);
    expect(s.untracked.map((x) => x.path)).toEqual(["new"]);
    expect(s.conflicts.map((x) => x.path)).toEqual(["clash"]);
  });

  test("the branch line says where HEAD is and how far from its upstream", () => {
    const r = { branch: "main", head: "abc", ahead: 0, behind: 0, upstream: null };
    expect(branchLine(r)).toBe("main");
    expect(branchLine({ ...r, upstream: "origin/main" })).toBe("main · up to date");
    expect(branchLine({ ...r, upstream: "origin/main", ahead: 2, behind: 1 })).toBe("main · 2 ahead, 1 behind of origin/main");
    expect(branchLine({ ...r, branch: null })).toBe("detached at abc");
    expect(branchLine({ ...r, branch: "main", head: null })).toBe("main");
    expect(branchLine({ ...r, branch: null, head: null })).toBe("no commits yet");
  });

  test("file filter matches path, rename origin and status words in any order", () => {
    const files = [
      f("mobile/web/src/views/Alerts.tsx", ".", "M"),
      f("mobile/web/src/old.ts", "R", ".", { from: "mobile/web/src/prev.ts" }),
      f("docs/notes.md", ".", "?", { untracked: true }),
    ];
    expect(filterGitFiles(files, "").length).toBe(3);
    expect(filterGitFiles(files, "alerts modified").map((x) => x.path)).toEqual(["mobile/web/src/views/Alerts.tsx"]);
    expect(filterGitFiles(files, "prev renamed").map((x) => x.path)).toEqual(["mobile/web/src/old.ts"]);
    expect(filterGitFiles(files, "untracked md").map((x) => x.path)).toEqual(["docs/notes.md"]);
  });

  test("branch filter matches name and upstream words in any order", () => {
    const branches = [
      { name: "main", current: true, upstream: "origin/main" },
      { name: "fix/quota-alert", current: false, upstream: "fork/quota-alert" },
      { name: "feat/mobile-search", current: false, upstream: null },
    ];
    expect(filterBranches(branches, "").length).toBe(3);
    expect(filterBranches(branches, "quota fork").map((b) => b.name)).toEqual(["fix/quota-alert"]);
    expect(filterBranches(branches, "MOBILE feat").map((b) => b.name)).toEqual(["feat/mobile-search"]);
  });

  test("git chip formats remote info, sync counts, and short URLs", () => {
    expect(shortRemoteUrl("git@github.com:travisdinh/em-pi.git")).toBe("github.com/travisdinh/em-pi");
    expect(shortRemoteUrl("https://user@github.com/travisdinh/em-pi.git/")).toBe("github.com/travisdinh/em-pi");

    expect(gitChipText(undefined)).toBe("Git");
    expect(gitChipText(null)).toBe("Git");
    expect(gitChipText({ branch: "main", head: "abc", changed: 1, ahead: 2, behind: 1, upstream: "origin/main", remote: { name: "origin", url: "git@github.com:travisdinh/em-pi.git" } })).toBe("Git · origin/main ↑2 ↓1");
    expect(gitChipText({ branch: "feat", head: "abc", changed: 0, ahead: 0, behind: 0, upstream: null, remote: { name: "origin", url: "https://github.com/travisdinh/em-pi.git" } })).toBe("Git · origin");
    expect(gitChipText({ branch: "local", head: "abc", changed: 0, ahead: 0, behind: 0, upstream: null, remote: null })).toBe("Git · local");

    expect(gitChipTitle({ branch: "main", head: "abc", changed: 0, ahead: 2, behind: 0, upstream: "origin/main", remote: { name: "origin", url: "git@github.com:travisdinh/em-pi.git" } })).toBe("main · tracking origin/main · 2 ahead · origin: github.com/travisdinh/em-pi");
    expect(remoteSummary([])).toBe("No remote configured");
    expect(remoteSummary([{ name: "origin", url: "git@github.com:travisdinh/em-pi.git" }])).toBe("origin · github.com/travisdinh/em-pi");
  });

  test("the remote line shows the raw url, not the short host/path", () => {
    expect(remoteUrls([])).toBe("No remote configured");
    expect(remoteUrls([{ name: "origin", url: "git@github.com:travisdinh/em-pi.git" }])).toBe("origin: git@github.com:travisdinh/em-pi.git");
    expect(remoteUrls([{ name: "origin", url: "https://github.com/a/b.git" }, { name: "up", url: "https://x/y" }])).toBe("origin: https://github.com/a/b.git  ·  up: https://x/y");
  });
  test("the author line renders name and email, either alone, or nothing", () => {
    expect(authorLine({ name: "Ada", email: "ada@example.com" })).toBe("Ada <ada@example.com>");
    expect(authorLine({ name: "Ada", email: "" })).toBe("Ada");
    expect(authorLine({ name: "", email: "ada@example.com" })).toBe(" <ada@example.com>");
    expect(authorLine(null)).toBe("");
    expect(authorLine(undefined)).toBe("");
  });
});
