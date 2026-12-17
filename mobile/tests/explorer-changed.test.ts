import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { changedInFolder, fileChange, parseChanged } from "../explorer-changed.ts";
import { changedRows, isChanged } from "../web/src/explorerLogic.ts";

describe("parseChanged", () => {
  test("keeps modified, added and untracked paths, drops deleted ones and a rename's old name", () => {
    const out = [" M a.ts", "A  b.ts", "?? new/", "UU both.ts", " D gone.ts", "R  moved.ts", "old.ts", ""].join("\0");
    expect(parseChanged(out, "")).toEqual(["a.ts", "b.ts", "new/", "both.ts", "moved.ts"]);
  });

  test("a folder's own place in the repository is cut from the paths", () => {
    expect(parseChanged([" M app/src/a.ts", " M other/b.ts", ""].join("\0"), "app/")).toEqual(["src/a.ts"]);
  });
});

describe("isChanged", () => {
  test("a file is marked by its path, a folder by anything changed inside it", () => {
    const paths = ["src/a.ts", "fresh/"];
    expect(isChanged(paths, { path: "src/a.ts", kind: "file" })).toBe(true);
    expect(isChanged(paths, { path: "src", kind: "dir" })).toBe(true);
    expect(isChanged(paths, { path: "src/b.ts", kind: "file" })).toBe(false);
    expect(isChanged(paths, { path: "srcs", kind: "dir" })).toBe(false);
  });

  test("everything inside a new folder git listed whole counts as changed", () => {
    expect(isChanged(["fresh/"], { path: "fresh/deep.ts", kind: "file" })).toBe(true);
    expect(isChanged(["fresh/"], { path: "fresher", kind: "dir" })).toBe(false);
  });
});

describe("changedInFolder", () => {
  let repo = "";
  const sh = (args: string[]) => Bun.spawnSync(["git", "-C", repo, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null" } });
  beforeAll(() => {
    repo = mkdtempSync(join(tmpdir(), "empi-changed-"));
    sh(["init", "-q"]);
    mkdirSync(join(repo, "app"));
    writeFileSync(join(repo, "app", "kept.ts"), "1\n");
    writeFileSync(join(repo, "top.ts"), "1\n");
    sh(["add", "."]);
    sh(["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "init"]);
    writeFileSync(join(repo, "app", "kept.ts"), "2\n");
    writeFileSync(join(repo, "top.ts"), "2\n");
    mkdirSync(join(repo, "app", "fresh"));
    writeFileSync(join(repo, "app", "fresh", "x.ts"), "x\n");
  });
  afterAll(() => rmSync(repo, { recursive: true, force: true }));

  test("from a subfolder: only its files, paths relative to it", async () => {
    expect((await changedInFolder(join(repo, "app"))).sort()).toEqual(["fresh/", "kept.ts"]);
  });

  test("a file's change counts the staged part too, and an untracked file shows whole", async () => {
    const app = join(repo, "app");
    sh(["add", "app/kept.ts"]);
    writeFileSync(join(app, "kept.ts"), "3\n");
    const kept = await fileChange(app, "kept.ts", join(app, "kept.ts"));
    expect(kept.ok && kept.diff).toContain("-1\n+3");
    const fresh = await fileChange(app, "fresh/x.ts", join(app, "fresh", "x.ts"));
    expect(fresh.ok && fresh.diff).toContain("+x");
  });

  test("a folder outside any repository has nothing changed", async () => {
    const plain = mkdtempSync(join(tmpdir(), "empi-plain-"));
    try {
      expect(await changedInFolder(plain)).toEqual([]);
    } finally {
      rmSync(plain, { recursive: true, force: true });
    }
  });
});

describe("changedRows", () => {
  test("sorted rows, a new folder becomes a folder row, and the cut is counted", () => {
    const { rows, more } = changedRows(["z.ts", "fresh/", "a/b.ts"], 2);
    expect(rows).toEqual([{ path: "a/b.ts", kind: "file" }, { path: "fresh", kind: "dir" }]);
    expect(more).toBe(1);
  });
});
