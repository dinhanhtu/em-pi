import { describe, expect, test } from "bun:test";
import { parseStatus } from "../git-status.ts";

const z = (...parts: string[]) => parts.join("\0") + "\0";

describe("git status, porcelain v2 with -z", () => {
  test("reads the branch line: name, head, upstream, ahead and behind", () => {
    const s = parseStatus(z("# branch.oid 0123456789abcdef", "# branch.head feat/x", "# branch.upstream origin/feat/x", "# branch.ab +2 -1"));
    expect(s).toMatchObject({ branch: "feat/x", head: "01234567", upstream: "origin/feat/x", ahead: 2, behind: 1, files: [] });
  });

  test("a detached HEAD has no branch, and a repository with no commit has no head", () => {
    expect(parseStatus(z("# branch.oid abcdef0123456789", "# branch.head (detached)")).branch).toBeNull();
    const fresh = parseStatus(z("# branch.oid (initial)", "# branch.head main"));
    expect(fresh).toMatchObject({ branch: "main", head: null, upstream: null, ahead: 0 });
  });

  test("tells staged from unstaged from untracked, and keeps paths that contain spaces", () => {
    const s = parseStatus(
      z(
        "1 M. N... 100644 100644 100644 aaa bbb staged only.ts",
        "1 .M N... 100644 100644 100644 aaa bbb worktree.ts",
        "1 MM N... 100644 100644 100644 aaa bbb both.ts",
        "1 .D N... 100644 100644 000000 aaa bbb gone.ts",
        "? new file.md",
      ),
    );
    expect(s.files).toEqual([
      { path: "staged only.ts", index: "M", worktree: "." },
      { path: "worktree.ts", index: ".", worktree: "M" },
      { path: "both.ts", index: "M", worktree: "M" },
      { path: "gone.ts", index: ".", worktree: "D" },
      { path: "new file.md", index: ".", worktree: "?", untracked: true },
    ]);
  });

  test("a rename carries its old name from the next field, which is not a file of its own", () => {
    const s = parseStatus(z("2 R. N... 100644 100644 100644 aaa bbb R100 new name.ts", "old name.ts", "? after.ts"));
    expect(s.files).toEqual([
      { path: "new name.ts", from: "old name.ts", index: "R", worktree: "." },
      { path: "after.ts", index: ".", worktree: "?", untracked: true },
    ]);
  });

  test("an unmerged file is a conflict", () => {
    const s = parseStatus(z("u UU N... 100644 100644 100644 100644 aaa bbb ccc clash.ts"));
    expect(s.files).toEqual([{ path: "clash.ts", index: "U", worktree: "U", conflict: true }]);
  });
});
