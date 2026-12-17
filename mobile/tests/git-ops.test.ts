import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyAction, defaultAuthor, fileDiff, listBranches, listRemotes, parseAction, readStatus, repoRoot } from "../git-ops.ts";

let dir = "";
const saved = { global: process.env.GIT_CONFIG_GLOBAL, system: process.env.GIT_CONFIG_SYSTEM };
const restore = (k: string, v: string | undefined) => (v === undefined ? delete process.env[k] : (process.env[k] = v));
const sh = (...args: string[]) => {
  const p = Bun.spawnSync(["git", "-C", dir, ...args], { env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" } });
  if (p.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${p.stderr}`);
  return p.stdout.toString();
};
const put = (name: string, text: string) => writeFileSync(join(dir, name), text);
const names = async (pick: (f: { index: string; worktree: string }) => boolean) => (await readStatus(dir))!.files.filter(pick).map((f) => f.path).sort();

beforeAll(() => {
  // The tests run git against their own config, never the user's.
  process.env.GIT_CONFIG_GLOBAL = "/dev/null";
  process.env.GIT_CONFIG_SYSTEM = "/dev/null";
  dir = mkdtempSync(join(tmpdir(), "empi-git-"));
  sh("init", "-q", "-b", "main");
  sh("config", "user.email", "t@example.com");
  sh("config", "user.name", "t");
  put("a.txt", "one\n");
  put("b.txt", "one\n");
  sh("add", "-A");
  sh("commit", "-q", "-m", "first");
});
afterAll(() => {
  restore("GIT_CONFIG_GLOBAL", saved.global);
  restore("GIT_CONFIG_SYSTEM", saved.system);
  rmSync(dir, { recursive: true, force: true });
});

describe("git for a pane's project", () => {
  test("finds the repository from a sub-directory, and none outside one", async () => {
    mkdirSync(join(dir, "sub"));
    expect(await repoRoot(join(dir, "sub"))).toBe(await repoRoot(dir));
    expect(await repoRoot(tmpdir())).toBeNull();
  });

  test("stages and unstages a file, and stage-all picks up new and deleted files", async () => {
    put("a.txt", "two\n");
    put("new one.txt", "x\n");
    rmSync(join(dir, "b.txt"));
    expect(await names((f) => f.index !== ".")).toEqual([]);

    expect(await applyAction(dir, { action: "stage", paths: ["a.txt"] })).toEqual({ ok: true });
    expect(await names((f) => f.index !== ".")).toEqual(["a.txt"]);
    expect(await applyAction(dir, { action: "unstage", paths: ["a.txt"] })).toEqual({ ok: true });
    expect(await names((f) => f.index !== ".")).toEqual([]);

    expect(await applyAction(dir, { action: "stage-all" })).toEqual({ ok: true });
    expect(await names((f) => f.index !== ".")).toEqual(["a.txt", "b.txt", "new one.txt"]);
    expect(await applyAction(dir, { action: "unstage-all" })).toEqual({ ok: true });
    expect(await names((f) => f.index !== ".")).toEqual([]);
  });

  test("only files git lists as changed can be named, so a path cannot reach outside the changes", async () => {
    const r = await applyAction(dir, { action: "stage", paths: ["../../etc/passwd"] });
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect(await applyAction(dir, { action: "stage", paths: ["a.txt", "--all"] })).toMatchObject({ ok: false });
    expect(await names((f) => f.index !== ".")).toEqual([]);
  });

  test("shows a file's diff, staged or not, and an untracked file as all added", async () => {
    const st = (await readStatus(dir))!;
    const plain = await fileDiff(dir, st, "a.txt", false);
    expect(plain).toMatchObject({ ok: true });
    expect(plain.ok && plain.diff).toContain("+two");
    expect(await fileDiff(dir, st, "a.txt", true)).toMatchObject({ ok: true, diff: "" });
    const fresh = await fileDiff(dir, st, "new one.txt", false);
    expect(fresh.ok && fresh.diff).toContain("+x");
    expect(await fileDiff(dir, st, "nope.txt", false)).toMatchObject({ ok: false });
  });

  test("creates and switches branches; names must be valid, new, or existing", async () => {
    expect(await applyAction(dir, { action: "create", branch: "feat/x" })).toEqual({ ok: true });
    expect((await readStatus(dir))!.branch).toBe("feat/x");
    expect((await listBranches(dir)).map((b) => [b.name, b.current]).sort()).toEqual([["feat/x", true], ["main", false]]);

    expect(await applyAction(dir, { action: "create", branch: "feat/x" })).toMatchObject({ ok: false, status: 409 });
    expect(await applyAction(dir, { action: "create", branch: "bad name" })).toMatchObject({ ok: false, status: 400 });
    expect(await applyAction(dir, { action: "create", branch: "-c" })).toMatchObject({ ok: false, status: 400 });
    expect(await applyAction(dir, { action: "switch", branch: "ghost" })).toMatchObject({ ok: false, status: 404 });

    expect(await applyAction(dir, { action: "switch", branch: "main" })).toEqual({ ok: true });
    expect((await readStatus(dir))!.branch).toBe("main");
  });

  test("git's own refusal to switch over conflicting changes reaches the caller", async () => {
    sh("add", "-A");
    sh("commit", "-q", "-m", "second");
    await applyAction(dir, { action: "create", branch: "other" });
    put("a.txt", "other\n");
    sh("commit", "-q", "-am", "other side");
    sh("switch", "-q", "main");
    put("a.txt", "dirty main\n");
    const r = await applyAction(dir, { action: "switch", branch: "other" });
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect(r.ok === false && r.error).toContain("a.txt");
  });

  test("commits what is staged and answers the short hash; unstaged edits stay out", async () => {
    expect(await applyAction(dir, { action: "commit", message: "nothing yet" })).toMatchObject({ ok: false, status: 409, error: "Nothing is staged." });
    put("a.txt", "committed from the phone\n");
    put("b.txt", "left alone\n");
    await applyAction(dir, { action: "stage", paths: ["a.txt"] });
    const r = await applyAction(dir, { action: "commit", message: "  phone commit\n\nwith a body  " });
    expect(r).toMatchObject({ ok: true });
    expect(r.ok && r.commit).toBe(sh("rev-parse", "--short", "HEAD").trim());
    expect(sh("log", "-1", "--format=%B").trim()).toBe("phone commit\n\nwith a body");
    expect(sh("show", "--name-only", "--format=", "HEAD").trim()).toBe("a.txt");
    expect(await names((f) => f.worktree !== ".")).toEqual(["b.txt"]);
  });

  test("a failing hook's output is the error, and nothing is committed", async () => {
    const hook = join(dir, ".git", "hooks", "pre-commit");
    writeFileSync(hook, "#!/bin/sh\necho 'lint failed: no tabs please' >&2\nexit 1\n");
    chmodSync(hook, 0o755);
    const before = sh("rev-parse", "HEAD");
    await applyAction(dir, { action: "stage", paths: ["b.txt"] });
    const r = await applyAction(dir, { action: "commit", message: "blocked" });
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect(r.ok === false && r.error).toContain("lint failed: no tabs please");
    expect(sh("rev-parse", "HEAD")).toBe(before);
    rmSync(hook);
  });

  test("an unmerged file blocks the commit with a message of its own", async () => {
    sh("commit", "-q", "-am", "settle b");
    sh("switch", "-q", "-c", "left");
    put("a.txt", "left\n");
    sh("commit", "-q", "-am", "left");
    sh("switch", "-q", "main");
    put("a.txt", "right\n");
    sh("commit", "-q", "-am", "right");
    Bun.spawnSync(["git", "-C", dir, "merge", "left"]);
    expect(await applyAction(dir, { action: "commit", message: "merge" })).toMatchObject({ ok: false, status: 409, error: "Resolve the conflicts first." });
    sh("merge", "--abort");
  });

  test("request bodies: known actions only, and a bounded list of paths", () => {
    expect(parseAction({ action: "stage", paths: ["a"] })).toEqual({ action: "stage", paths: ["a"] });
    expect(parseAction({ action: "stage-all" })).toEqual({ action: "stage-all" });
    expect(parseAction({ action: "switch", branch: "x" })).toEqual({ action: "switch", branch: "x" });
    for (const action of ["push", "pull", "fetch"] as const) expect(parseAction({ action, force: true })).toEqual({ action });
    expect(parseAction({ action: "commit", message: "  hi  " })).toEqual({ action: "commit", message: "hi" });
    for (const bad of [null, {}, { action: "reset" }, { action: "stage" }, { action: "stage", paths: [] }, { action: "stage", paths: [1] }, { action: "switch" }, { action: "commit" }, { action: "commit", message: "   " }, { action: "commit", message: "x".repeat(4001) }, { action: "stage", paths: Array(201).fill("a") }]) {
      expect(typeof parseAction(bad)).toBe("string");
    }
  });

  test("lists configured remotes deduplicated by name", async () => {
    expect(await listRemotes(dir)).toEqual([]);
    sh("remote", "add", "origin", "https://github.com/example/repo.git");
    sh("remote", "add", "upstream", "git@github.com:org/repo.git");
    expect(await listRemotes(dir)).toEqual([
      { name: "origin", url: "https://github.com/example/repo.git" },
      { name: "upstream", url: "git@github.com:org/repo.git" },
    ]);
  });

  test("reads the effective commit identity, or null when none is set", async () => {
    expect(await defaultAuthor(dir)).toEqual({ name: "t", email: "t@example.com" }); // set in beforeAll
    sh("config", "user.name", "Travis Dinh");
    expect(await defaultAuthor(dir)).toEqual({ name: "Travis Dinh", email: "t@example.com" });
    const bare = mkdtempSync(join(tmpdir(), "empi-git-bare-"));
    try {
      Bun.spawnSync(["git", "-C", bare, "init", "-q"], { env: { ...process.env, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null" } });
      expect(await defaultAuthor(bare)).toBeNull();
    } finally {
      rmSync(bare, { recursive: true, force: true });
    }
  });
});
