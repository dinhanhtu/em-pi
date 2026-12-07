import { describe, expect, test } from "bun:test";
import { routineFolder, routineGit } from "../routine-git.ts";
import type { GitStatus } from "../git-status.ts";
import type { KnownRoutine } from "../routine-known.ts";

const routine = (name: string, project: string | null, cwd: string | null) => ({ name, project, cwd }) as KnownRoutine;
const status = (n: number): GitStatus => ({
  branch: "main", head: "abc", upstream: "origin/main", ahead: 1, behind: 0,
  files: Array.from({ length: n }, (_, i) => (i === 0 ? { path: "new.ts", index: ".", worktree: ".", untracked: true } : { path: `f${i}.ts`, index: i === 1 ? "A" : ".", worktree: i === 1 ? "." : "M" })),
});
const list = async () => ({ routines: [routine("features", "/code/shop", null), routine("loose", null, null)] });

describe("the git state of a routine's project", () => {
  test("the project wins over a command folder, and a relative or home folder is not a place to read", () => {
    expect(routineFolder({ project: "/code/shop", cwd: "/tmp" })).toBe("/code/shop");
    expect(routineFolder({ project: null, cwd: "/srv/app" })).toBe("/srv/app");
    expect(routineFolder({ project: null, cwd: "~/app" })).toBeNull();
    expect(routineFolder({ project: null, cwd: null })).toBeNull();
  });

  test("new, staged and edited files are all listed with their letter, and a long list is cut but still counted", async () => {
    const got = await routineGit("features", list, async () => status(30), 1_000_000);
    expect(got?.changed).toBe(30);
    expect(got?.files).toHaveLength(12);
    expect(got?.files.slice(0, 3)).toEqual([{ path: "new.ts", letter: "?" }, { path: "f1.ts", letter: "A" }, { path: "f2.ts", letter: "M" }]);
  });

  test("only a listed routine's folder is read, and git is asked once in 5 s however often the card polls", async () => {
    const read: string[] = [];
    const reader = async (folder: string) => (read.push(folder), status(2));
    await routineGit("features", list, reader, 2_000_000);
    await routineGit("features", list, reader, 2_003_000);
    expect(await routineGit("loose", list, reader, 2_003_000)).toBeNull();
    expect(await routineGit("../etc", list, reader, 2_003_000)).toBeNull();
    await routineGit("features", list, reader, 2_006_000);
    expect(read).toEqual(["/code/shop", "/code/shop"]);
  });

  test("a folder git cannot read is no state, not an error", async () => {
    expect(await routineGit("features", list, async () => { throw new Error("boom"); }, 3_000_000)).toBeNull();
  });
});
