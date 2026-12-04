import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyAction, readStatus } from "../git-ops.ts";

// Two clones of one bare repository, so a push from one is something to pull in the other. Nothing here leaves tmp.
let top = "";
let a = "";
let b = "";
let bare = "";
const saved = { global: process.env.GIT_CONFIG_GLOBAL, system: process.env.GIT_CONFIG_SYSTEM };
const restore = (k: string, v: string | undefined) => (v === undefined ? delete process.env[k] : (process.env[k] = v));
const git = (dir: string, ...args: string[]) => {
  const p = Bun.spawnSync(["git", "-C", dir, ...args]);
  if (p.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${p.stderr}`);
  return p.stdout.toString().trim();
};
const commit = (dir: string, file: string, text: string) => {
  writeFileSync(join(dir, file), text);
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", `${file}: ${text.trim()}`);
};

beforeAll(() => {
  process.env.GIT_CONFIG_GLOBAL = "/dev/null";
  process.env.GIT_CONFIG_SYSTEM = "/dev/null";
  top = mkdtempSync(join(tmpdir(), "empi-sync-"));
  bare = join(top, "remote.git");
  a = join(top, "a");
  b = join(top, "b");
  git(top, "init", "-q", "--bare", "-b", "main", bare);
  git(top, "clone", "-q", bare, a);
  for (const d of [a]) {
    git(d, "config", "user.email", "t@example.com");
    git(d, "config", "user.name", "t");
  }
  commit(a, "one.txt", "one\n");
  git(a, "push", "-q", "-u", "origin", "main");
  git(top, "clone", "-q", bare, b);
  git(b, "config", "user.email", "t@example.com");
  git(b, "config", "user.name", "t");
});
afterAll(() => {
  restore("GIT_CONFIG_GLOBAL", saved.global);
  restore("GIT_CONFIG_SYSTEM", saved.system);
  rmSync(top, { recursive: true, force: true });
});

describe("push, pull and fetch", () => {
  test("pushes the commits ahead of the upstream, and says when there are none", async () => {
    commit(a, "two.txt", "two\n");
    commit(a, "three.txt", "three\n");
    await applyAction(a, { action: "fetch" });
    expect(await applyAction(a, { action: "push" })).toEqual({ ok: true, message: "Pushed 2 commits to origin/main." });
    expect(git(bare, "log", "--format=%s", "main")).toContain("three.txt: three");
    await applyAction(a, { action: "fetch" });
    expect(await applyAction(a, { action: "push" })).toEqual({ ok: true, message: "Already up to date." });
  });

  test("fetch shows how far behind a branch is without touching the files", async () => {
    expect((await readStatus(b))!.behind).toBe(0);
    expect(await applyAction(b, { action: "fetch" })).toEqual({ ok: true, message: "Fetched." });
    expect((await readStatus(b))!.behind).toBe(2);
    expect(Bun.file(join(b, "two.txt")).size).toBe(0); // not there yet
  });

  test("pulls by fast-forward and counts what came in", async () => {
    expect(await applyAction(b, { action: "pull" })).toEqual({ ok: true, message: "Pulled 2 commits." });
    expect(git(b, "log", "-1", "--format=%s")).toBe("three.txt: three");
    expect(await applyAction(b, { action: "pull" })).toEqual({ ok: true, message: "Already up to date." });
  });

  test("a push that would overwrite the remote is refused with git's reason, and the remote is unchanged", async () => {
    commit(a, "four.txt", "four\n");
    commit(b, "five.txt", "five\n");
    await applyAction(a, { action: "push" });
    const head = git(bare, "rev-parse", "main");
    const r = await applyAction(b, { action: "push" });
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect(r.ok === false && r.error).toContain("rejected");
    expect(git(bare, "rev-parse", "main")).toBe(head);
  });

  test("a pull that would need a merge is refused and leaves the branch where it was", async () => {
    const before = git(b, "rev-parse", "HEAD");
    const r = await applyAction(b, { action: "pull" });
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect(r.ok === false && r.error).toMatch(/fast-forward|diverg/i);
    expect(r.ok === false && r.error).not.toContain("hint:");
    expect(git(b, "rev-parse", "HEAD")).toBe(before);
  });

  test("a branch with no upstream is pushed to origin and tracks it", async () => {
    git(a, "switch", "-q", "-c", "feat/new");
    commit(a, "six.txt", "six\n");
    expect(await applyAction(a, { action: "push" })).toEqual({ ok: true, message: "Pushed feat/new to origin." });
    expect((await readStatus(a))!.upstream).toBe("origin/feat/new");
    expect(git(bare, "branch", "--list", "feat/new")).toContain("feat/new");
  });

  test("no origin, or a detached HEAD, is a plain refusal", async () => {
    const lone = join(top, "lone");
    git(top, "init", "-q", "-b", "main", lone);
    git(lone, "config", "user.email", "t@example.com");
    git(lone, "config", "user.name", "t");
    commit(lone, "x.txt", "x\n");
    expect(await applyAction(lone, { action: "push" })).toMatchObject({ ok: false, status: 409, error: expect.stringContaining("no origin") });
    git(a, "checkout", "-q", "--detach");
    expect(await applyAction(a, { action: "pull" })).toMatchObject({ ok: false, status: 409, error: expect.stringContaining("detached") });
  });
});
