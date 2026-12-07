import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readStatus } from "../git-run.ts";
import { routineDiff, routineFolder, routineGit, parseRemote, webRemote } from "../routine-git.ts";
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

  test("a file's change is read only for a file the status lists, so a path in the request cannot reach any other", async () => {
    const dir = mkdtempSync(join(tmpdir(), "rg-"));
    const run = (...a: string[]) => Bun.spawnSync(["git", ...a], { cwd: dir, env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null" } });
    run("init", "-q"); run("config", "user.email", "t@t"); run("config", "user.name", "t");
    writeFileSync(join(dir, "a.txt"), "one\n"); run("add", "."); run("commit", "-qm", "first");
    writeFileSync(join(dir, "a.txt"), "two\n"); run("add", "a.txt"); // staged
    writeFileSync(join(dir, "a.txt"), "three\n"); // and edited again, so only a diff against HEAD shows both
    writeFileSync(join(dir, "new.txt"), "fresh\n");
    const here = async () => ({ routines: [routine("features", dir, null)] });
    const tracked = await routineDiff("features", "a.txt", here, readStatus);
    expect(tracked?.diff).toContain("-one");
    expect(tracked?.diff).toContain("+three");
    expect((await routineDiff("features", "new.txt", here, readStatus))?.diff).toContain("+fresh");
    expect(await routineDiff("features", "../../etc/passwd", here, readStatus)).toBeNull();
    expect(await routineDiff("loose", "a.txt", list, readStatus)).toBeNull();
    rmSync(dir, { recursive: true });
  });
});

describe("the GitHub page of a routine's project", () => {
  test("ssh, https and .git forms of a GitHub remote give one web address; any other host or shape gives none", () => {
    for (const u of ["git@github.com:travisdinh/em-pi.git", "ssh://git@github.com/travisdinh/em-pi", "https://github.com/travisdinh/em-pi.git", "https://x-token@github.com/travisdinh/em-pi/\n"]) {
      expect(webRemote(u)).toBe("https://github.com/travisdinh/em-pi");
    }
    for (const u of ["https://github.com.evil.sh/o/r", "git@github.com:o/r/extra.git", "git@bitbucket.org:o/r.git", "ssh://git@-oProxyCommand=x/o/r", "https://github.com/o", "http://github.com/o/r", "/srv/repos/r.git", ""]) {
      expect(webRemote(u)).toBeNull();
    }
  });

  test("a GitLab remote keeps its groups, and a host that is only an ssh alias is told apart from a real one", () => {
    expect(webRemote("git@gitlab.vinova.sg:vinova/project-koufu/specs/specs.git")).toBe("https://gitlab.vinova.sg/vinova/project-koufu/specs/specs");
    expect(webRemote("ssh://git@gitlab.com:2222/o/r.git")).toBe("https://gitlab.com/o/r");
    expect(parseRemote("git@koufu:travisdinh/em-pi.git")).toEqual({ host: "koufu", path: "travisdinh/em-pi", viaSsh: true });
    expect(webRemote("git@koufu:travisdinh/em-pi.git")).toBeNull();
    expect(parseRemote("https://tok@gitlab.x.io/g/r.git")).toEqual({ host: "gitlab.x.io", path: "g/r", viaSsh: false });
  });

  test("the remote rides along with the status, and a routine whose remote cannot be read still gets its status", async () => {
    const got = await routineGit("features", list, async () => status(1), 5_000_000, async () => "https://github.com/o/r");
    expect(got?.remote).toBe("https://github.com/o/r");
    const none = await routineGit("features", list, async () => status(1), 6_000_000, async () => null);
    expect(none?.branch).toBe("main");
    expect(none?.remote).toBeNull();
  });
});
