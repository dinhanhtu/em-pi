import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { commitDetail, commitFileDiff, listLog, parseNameStatus } from "../git-log.ts";
import { commitAge } from "../web/src/git.ts";

let dir = "";
let empty = "";
const saved = { global: process.env.GIT_CONFIG_GLOBAL, system: process.env.GIT_CONFIG_SYSTEM };
const restore = (k: string, v: string | undefined) => (v === undefined ? delete process.env[k] : (process.env[k] = v));
const sh = (cwd: string, ...args: string[]) => {
  const p = Bun.spawnSync(["git", "-C", cwd, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" } });
  if (p.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${p.stderr}`);
  return p.stdout.toString().trim();
};
const put = (name: string, text: string) => writeFileSync(join(dir, name), text);
const commit = (msg: string) => {
  sh(dir, "add", "-A");
  sh(dir, "commit", "-q", "-m", msg);
  return sh(dir, "rev-parse", "HEAD");
};
const init = (d: string) => {
  sh(d, "init", "-q", "-b", "main");
  sh(d, "config", "user.email", "t@example.com");
  sh(d, "config", "user.name", "Tess");
};

let first = "";
let second = "";
let merge = "";

beforeAll(() => {
  process.env.GIT_CONFIG_GLOBAL = "/dev/null";
  process.env.GIT_CONFIG_SYSTEM = "/dev/null";
  dir = mkdtempSync(join(tmpdir(), "empi-glog-"));
  empty = mkdtempSync(join(tmpdir(), "empi-glog-empty-"));
  init(dir);
  init(empty);
  put("a.txt", "one\ntwo\nthree\nfour\nfive\n");
  put("*", "glob\n");
  first = commit("first: add a");
  sh(dir, "mv", "a.txt", "b.txt");
  put("b.txt", "one\ntwo\nthree\nfour\nfive\nsix\n");
  rmSync(join(dir, "*"));
  second = commit("second: rename a to b\n\nBody line one.\nBody line two.");
  sh(dir, "tag", "v1");
  sh(dir, "switch", "-q", "-c", "side");
  put("side.txt", "side\n");
  commit("side work");
  sh(dir, "switch", "-q", "main");
  put("main.txt", "main\n");
  commit("main work");
  sh(dir, "merge", "-q", "--no-ff", "-m", "merge side", "side");
  merge = sh(dir, "rev-parse", "HEAD");
});
afterAll(() => {
  restore("GIT_CONFIG_GLOBAL", saved.global);
  restore("GIT_CONFIG_SYSTEM", saved.system);
  rmSync(dir, { recursive: true, force: true });
  rmSync(empty, { recursive: true, force: true });
});

describe("git history for a pane's project", () => {
  test("pages the log newest first and says whether older commits remain", async () => {
    const p1 = await listLog(dir, 0, 2);
    expect(p1.commits.map((c) => c.subject)).toEqual(["merge side", "main work"]);
    expect(p1.more).toBe(true);
    const p2 = await listLog(dir, 2, 10);
    expect(p2.commits.map((c) => c.subject)).toEqual(["side work", "second: rename a to b", "first: add a"]);
    expect(p2.more).toBe(false);
    expect(p1.commits[0]).toMatchObject({ hash: merge, author: "Tess" });
    expect(p1.commits[0]!.short).toBe(merge.slice(0, p1.commits[0]!.short.length));
    expect(Number.isNaN(Date.parse(p1.commits[0]!.date))).toBe(false);
  });

  test("names the branches and tags a commit carries", async () => {
    const all = (await listLog(dir, 0, 10)).commits;
    expect(all[0]!.refs).toContain("HEAD -> main");
    expect(all.find((c) => c.subject.startsWith("second"))!.refs).toContain("tag: v1");
  });

  test("a repository without commits has an empty log, and a limit past the cap is clamped", async () => {
    expect(await listLog(empty, 0, 30)).toEqual({ commits: [], more: false });
    expect((await listLog(dir, 0, 100000)).commits).toHaveLength(5);
  });

  test("a commit lists its files with renames and deletions, and its body", async () => {
    const d = (await commitDetail(dir, second))!;
    expect(d.subject).toBe("second: rename a to b");
    expect(d.body).toBe("Body line one.\nBody line two.");
    expect(d.files).toEqual(expect.arrayContaining([{ path: "b.txt", from: "a.txt", status: "R" }, { path: "*", status: "D" }]));
    expect((await commitDetail(dir, first))!.files.map((f) => f.path).sort()).toEqual(["*", "a.txt"]);
  });

  test("a merge shows what it brought in against its first parent", async () => {
    expect((await commitDetail(dir, merge))!.files).toEqual([{ path: "side.txt", status: "A" }]);
  });

  test("only a hash of a commit in this repository is accepted, so a ref or option cannot be smuggled in", async () => {
    for (const bad of ["main", "HEAD", "--all", "v1", "../x", "", "zzzzzzz", "deadbeefdeadbeef"]) expect(await commitDetail(dir, bad)).toBeNull();
    expect(await commitDetail(dir, second.slice(0, 8))).toMatchObject({ hash: second });
  });

  test("a file's change in a commit is shown only for a path the commit lists, read literally", async () => {
    const r = await commitFileDiff(dir, second, "b.txt");
    expect(r.ok && r.diff).toContain("+six");
    expect(await commitFileDiff(dir, second, "side.txt")).toMatchObject({ ok: false });
    expect(await commitFileDiff(dir, second, "nope.txt")).toMatchObject({ ok: false });
    // "*" is a real file name here: it must show only that file, not every file as a glob would.
    const star = await commitFileDiff(dir, first, "*");
    expect(star.ok && star.diff).toContain("+glob");
    expect(star.ok && star.diff).not.toContain("a.txt");
    expect(await commitFileDiff(dir, "main", "b.txt")).toMatchObject({ ok: false });
  });

  test("parses --name-status -z for adds, renames and copies", () => {
    expect(parseNameStatus("A\0x\0R100\0old\0new\0M\0y\0")).toEqual([{ path: "x", status: "A" }, { path: "new", from: "old", status: "R" }, { path: "y", status: "M" }]);
    expect(parseNameStatus("")).toEqual([]);
  });

  test("a commit's age reads as time ago when recent and as a date when old", () => {
    const now = Date.parse("2026-12-05T12:00:00Z");
    expect(commitAge("2026-12-05T09:00:00Z", now)).toBe("3h ago");
    expect(commitAge("2026-01-02T09:00:00+07:00", now)).toBe("2026-01-02");
    expect(commitAge("garbage", now)).toBe("");
  });
});
