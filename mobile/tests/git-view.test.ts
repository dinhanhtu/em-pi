import { describe, expect, test } from "bun:test";
import { branchLine, filterBranches, filterGitFiles, gitSections } from "../web/src/git.ts";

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
});
