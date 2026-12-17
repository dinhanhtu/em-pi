import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadHistory, matchPrefix, parseHistory, TAIL_BYTES } from "../console-history.ts";

const dir = mkdtempSync(join(tmpdir(), "empi-hist-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("parseHistory", () => {
  test("reads extended and plain lines, newest first, each command kept once at its latest use", () => {
    const text = ": 1700000000:0;git status\nls -la\n: 1700000002:3;cargo test\n: 1700000003:0;git status\n\n";
    expect(parseHistory(text)).toEqual(["git status", "cargo test", "ls -la"]);
  });

  test("joins backslash-continued lines into one command, and a doubled trailing backslash ends it", () => {
    const text = ": 1:0;echo one \\\ntwo \\\nthree\n: 2:0;printf 'a\\\\'\n: 3:0;next\n";
    expect(parseHistory(text)).toEqual(["next", "printf 'a\\\\'", "echo one \ntwo \nthree"]);
  });
});

describe("matchPrefix", () => {
  const cmds = ["git status", "git stash", "Git x", "git", "git log\n--oneline", "ls"];
  test("case-sensitive, in order, never the prefix itself or a multi-line command", () => {
    expect(matchPrefix(cmds, "git", 10)).toEqual(["git status", "git stash"]);
    expect(matchPrefix(cmds, "git st", 1)).toEqual(["git status"]);
    expect(matchPrefix(cmds, "zzz", 5)).toEqual([]);
  });
});

describe("loadHistory", () => {
  test("a missing file is an empty history, not an error", async () => {
    expect(await loadHistory(join(dir, "nope"))).toEqual([]);
  });

  test("re-parses when the file changes, and reads only the tail of a huge one without its cut first line", async () => {
    const f = join(dir, "hist");
    writeFileSync(f, ": 1:0;one\n");
    expect(await loadHistory(f)).toEqual(["one"]);
    writeFileSync(f, ": 1:0;one\n: 2:0;two\n");
    expect(await loadHistory(f)).toEqual(["two", "one"]);
    const filler = `: 1:0;${"x".repeat(100)}\n`.repeat(Math.ceil(TAIL_BYTES / 107) + 10);
    writeFileSync(f, `: 1:0;oldest\n${filler}: 9:0;newest\n`);
    const got = await loadHistory(f);
    expect(got[0]).toBe("newest");
    expect(got).not.toContain("oldest");
    expect(got.every((c) => c === "newest" || c === "x".repeat(100))).toBe(true);
  });
});
