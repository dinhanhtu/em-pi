import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { recentFiles } from "../console-files.ts";
import { clearRuns, findRun, removeRun, startRun, summary, TAIL_CHARS } from "../console-runs.ts";
import { insertAt, shellWord, stepHistory } from "../web/src/consoleLogic.ts";

let dir = "";
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "empi-console-"));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const finish = async (id: string) => {
  for (let i = 0; i < 100; i++) {
    const r = findRun(dir, id)!;
    if (r.ended !== null) return r;
    await Bun.sleep(50);
  }
  throw new Error("run did not finish");
};

describe("console runs", () => {
  test("runs in the folder, merges stderr, and reports the exit code", async () => {
    const r = startRun(dir, "pwd; echo oops >&2; exit 3");
    if (typeof r === "string") throw new Error(r);
    const done = await finish(r.id);
    expect(done.exit).toBe(3);
    expect(done.output).toContain(dir);
    expect(done.output).toContain("oops");
  });
  test("a long output is cut to its tail in the list and whole on request", async () => {
    const r = startRun(dir, "head -c 20000 /dev/zero | tr '\\0' x; echo END");
    if (typeof r === "string") throw new Error(r);
    const done = await finish(r.id);
    const short = summary(done);
    expect(short.output.length).toBe(TAIL_CHARS);
    expect(short.shortened).toBe(true);
    expect(short.output.endsWith("END\n")).toBe(true);
    expect(summary(done, true).output.length).toBeGreaterThan(TAIL_CHARS);
  });
  test("Stop ends a command and what it started", async () => {
    const r = startRun(dir, "sleep 30 & wait");
    if (typeof r === "string") throw new Error(r);
    await Bun.sleep(150);
    r.stop();
    const done = await finish(r.id);
    expect(done.exit).not.toBe(0);
    expect(done.ended! - done.started).toBeLessThan(5000);
  });
  test("a finished run can be removed, a running one cannot", async () => {
    const a = startRun(dir, "sleep 30");
    const b = startRun(dir, "echo b");
    if (typeof a === "string" || typeof b === "string") throw new Error("not started");
    await finish(b.id);
    expect(removeRun(dir, a.id)).toBe(false);
    expect(removeRun(dir, b.id)).toBe(true);
    expect(findRun(dir, b.id)).toBeUndefined();
    clearRuns(dir);
    expect(findRun(dir, a.id)).toBeDefined();
    a.stop();
    await finish(a.id);
    clearRuns(dir);
    expect(findRun(dir, a.id)).toBeUndefined();
  });
  test("colour codes are stripped", async () => {
    const r = startRun(dir, "printf '\\033[31mred\\033[0m\\n'");
    if (typeof r === "string") throw new Error(r);
    expect((await finish(r.id)).output).toBe("red\n");
  });
});

describe("recent files", () => {
  test("newest first, relative to the folder, skipping dependency folders", async () => {
    mkdirSync(join(dir, "src"));
    mkdirSync(join(dir, "node_modules"));
    writeFileSync(join(dir, "old.txt"), "a");
    writeFileSync(join(dir, "src", "new.ts"), "b");
    writeFileSync(join(dir, "node_modules", "dep.js"), "c");
    utimesSync(join(dir, "old.txt"), new Date(2020, 1, 1), new Date(2020, 1, 1));
    const files = await recentFiles(dir);
    const names = files.map((f) => f.path);
    expect(names.indexOf("src/new.ts")).toBeLessThan(names.indexOf("old.txt"));
    expect(names.some((n) => n.includes("node_modules"))).toBe(false);
  });
});

describe("console input helpers", () => {
  test("a path is quoted only when the shell needs it", () => {
    expect(shellWord("src/a.ts")).toBe("src/a.ts");
    expect(shellWord("my file's.txt")).toBe(`'my file'\\''s.txt'`);
  });
  test("a snippet goes at the caret and keeps spacing sane", () => {
    expect(insertAt("ls ", 3, 3, "a.txt", true)).toEqual({ value: "ls a.txt", caret: 8 });
    expect(insertAt("cat|x", 3, 3, "a", true).value).toBe("cat a |x");
    expect(insertAt("echo hi", 5, 7, "|", false).value).toBe("echo |");
  });
  test("history stops at both ends", () => {
    expect(stepHistory(["a", "b"], 2, -1)).toBe(1);
    expect(stepHistory(["a", "b"], 0, -1)).toBe(0);
    expect(stepHistory(["a", "b"], 2, 1)).toBe(2);
  });
});
