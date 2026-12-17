import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { matchSubjects, parseSubjects, recentSubjects } from "../git-subjects.ts";

describe("parseSubjects", () => {
  test("keeps order, drops blanks, keeps each subject once at its latest use", () => {
    expect(parseSubjects("fix: b\n\nfeat: a\nfix: b\n  \nchore: c\n")).toEqual(["fix: b", "feat: a", "chore: c"]);
  });
});

describe("matchSubjects", () => {
  const list = ["feat: add x", "fix: y", "feat: add", "Feat: z"];
  test("newest first, case-sensitive, never the prefix itself, capped", () => {
    expect(matchSubjects(list, "feat: add", 5)).toEqual(["feat: add x"]);
    expect(matchSubjects(list, "f", 2)).toEqual(["feat: add x", "fix: y"]);
    expect(matchSubjects(list, "F", 5)).toEqual(["Feat: z"]);
  });
});

describe("recentSubjects", () => {
  let dir = "";
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "subj-"));
    const run = (...a: string[]) => Bun.spawn(["git", "-C", dir, "-c", "user.name=t", "-c", "user.email=t@t", ...a], { stdout: "ignore", stderr: "ignore" }).exited;
    await run("init", "-q");
    await run("commit", "-q", "--allow-empty", "-m", "first");
    await run("commit", "-q", "--allow-empty", "-m", "second");
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  test("reads a repository newest first and answers empty outside one", async () => {
    expect(await recentSubjects(dir)).toEqual(["second", "first"]);
    expect(await recentSubjects(tmpdir())).toEqual([]);
  });
});
