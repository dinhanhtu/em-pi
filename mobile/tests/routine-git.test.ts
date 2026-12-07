import { describe, expect, test } from "bun:test";
import { routineFolder, routineGit } from "../routine-git.ts";
import { paneGitReader } from "../pane-git.ts";
import type { KnownRoutine } from "../routine-known.ts";

const routine = (name: string, project: string | null, cwd: string | null) => ({ name, project, cwd }) as KnownRoutine;

describe("the git state of a routine's project", () => {
  test("the project wins over a command folder, and a relative or home folder is not a place to read", () => {
    expect(routineFolder({ project: "/code/shop", cwd: "/tmp" })).toBe("/code/shop");
    expect(routineFolder({ project: null, cwd: "/srv/app" })).toBe("/srv/app");
    expect(routineFolder({ project: null, cwd: "~/app" })).toBeNull();
    expect(routineFolder({ project: null, cwd: null })).toBeNull();
  });

  test("only a listed routine's folder is read; the first answer is empty while git runs, the next has it", async () => {
    const read: string[] = [];
    const reader = paneGitReader(async (cwd) => {
      read.push(cwd);
      return { branch: "main", head: "abc", files: [{}, {}], ahead: 1, behind: 0 } as never;
    }, 0);
    const list = async () => ({ routines: [routine("features", "/code/shop", null), routine("loose", null, null)] });
    expect(await routineGit("features", list, reader)).toBeNull();
    // The reader fills in from a promise, so let its read settle.
    await new Promise((r) => setTimeout(r, 5));
    expect(await routineGit("features", list, reader)).toMatchObject({ branch: "main", changed: 2, ahead: 1 });
    expect(await routineGit("loose", list, reader)).toBeNull();
    expect(await routineGit("../etc", list, reader)).toBeNull();
    expect(read).toEqual(["/code/shop", "/code/shop"]);
  });
});
