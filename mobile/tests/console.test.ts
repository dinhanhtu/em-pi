import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { recentFiles } from "../console-files.ts";
import { clearRuns, findRun, finishNote, labelRun, listRuns, markSeen, MAX_PINNED, onRunFinish, outputFileName, pendingRuns, pinRun, plainOutput, removeRun, startRun, summary, TAIL_CHARS, type Run } from "../console-runs.ts";
import { findAll, findLine, firstErrorLine, insertAt, lineAt, keepLines, markPieces, shellWord, stepHistory } from "../web/src/consoleLogic.ts";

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
  test("colour codes are kept for the view, but the finish note stays plain", async () => {
    const r = startRun(dir, "printf '\\033[31mred\\033[0m\\n'");
    if (typeof r === "string") throw new Error(r);
    const done = await finish(r.id);
    expect(done.output).toBe("\x1b[31mred\x1b[0m\n");
    expect(finishNote(done)).toBe("red");
  });
  test("a carriage-return progress overwrite replaces its line, as on a terminal", async () => {
    const r = startRun(dir, "printf 'top\\n10%%\\r50%%\\r100%%\\nend\\r\\n'");
    if (typeof r === "string") throw new Error(r);
    expect((await finish(r.id)).output).toBe("top\n100%\nend\n");
  });
});

describe("console input", () => {
  test("a running command can be answered, and the answer shows in the log", async () => {
    const r = startRun(dir, 'printf "go? "; read a; echo "got $a"');
    if (typeof r === "string") throw new Error(r);
    await Bun.sleep(150);
    r.input("y\n");
    const done = await finish(r.id);
    expect(done.output).toBe("go? y\ngot y\n");
    expect(done.exit).toBe(0);
  });
  test("ending the input lets a command that reads to the end finish", async () => {
    const r = startRun(dir, "wc -c");
    if (typeof r === "string") throw new Error(r);
    r.input("abc\n");
    r.input(null);
    expect((await finish(r.id)).output).toContain("4");
  });
  test("interrupt ends a command like Ctrl-C and lets it clean up", async () => {
    const r = startRun(dir, "trap 'echo cleaned; exit 130' INT; sleep 30");
    if (typeof r === "string") throw new Error(r);
    await Bun.sleep(200);
    r.interrupt();
    const done = await finish(r.id);
    expect(done.output).toContain("cleaned");
    expect(done.exit).toBe(130);
  });
  test("input to a finished command is ignored", async () => {
    const r = startRun(dir, "true");
    if (typeof r === "string") throw new Error(r);
    const done = await finish(r.id);
    done.input("late\n");
    expect(done.output).toBe("");
  });
});

describe("console download", () => {
  test("the saved text has no colour codes and the name comes from the command", async () => {
    const r = startRun(dir, "printf '\\033[31mred\\033[0m plain\\n'");
    if (typeof r === "string") throw new Error(r);
    const done = await finish(r.id);
    expect(done.output).toContain("\x1b[31m");
    expect(plainOutput(done)).toBe("red plain\n");
    removeRun(dir, r.id);
  });
  test("file names are safe and never empty", () => {
    expect(outputFileName("npm test -- --run")).toBe("npm-test-run.txt");
    expect(outputFileName('echo "a/b" > ../x.txt')).toBe("echo-a-b-x-txt.txt");
    expect(outputFileName("!!!")).toBe("output.txt");
    expect(outputFileName("x".repeat(100)).length).toBe(44);
  });
});

describe("console pin", () => {
  const quick = async (command: string) => {
    const r = startRun(dir, command);
    if (typeof r === "string") throw new Error(r);
    return finish(r.id);
  };
  test("Clear log keeps a pinned run and drops the rest; unpinned, it goes too", async () => {
    clearRuns(dir);
    const keep = await quick("echo keep");
    const drop = await quick("echo drop");
    expect(pinRun(dir, keep.id, true)).toBe("ok");
    clearRuns(dir);
    expect(findRun(dir, keep.id)).toBeDefined();
    expect(findRun(dir, drop.id)).toBeUndefined();
    expect(summary(keep).pinned).toBe(true);
    pinRun(dir, keep.id, false);
    clearRuns(dir);
    expect(findRun(dir, keep.id)).toBeUndefined();
  });
  test("a pinned run older than the last 8 stays listed", async () => {
    clearRuns(dir);
    const old = await quick("echo old");
    pinRun(dir, old.id, true);
    for (let i = 0; i < 9; i++) await quick(`echo ${i}`);
    expect(listRuns(dir).some((r) => r.id === old.id)).toBe(true);
    expect(listRuns(dir).length).toBe(9);
    pinRun(dir, old.id, false);
    clearRuns(dir);
  });
  test("only MAX_PINNED can be pinned, and an unknown run is gone", async () => {
    clearRuns(dir);
    const ids: string[] = [];
    for (let i = 0; i < MAX_PINNED + 1; i++) ids.push((await quick(`echo ${i}`)).id);
    for (const id of ids.slice(0, MAX_PINNED)) expect(pinRun(dir, id, true)).toBe("ok");
    expect(pinRun(dir, ids[MAX_PINNED]!, true)).toBe("full");
    expect(pinRun(dir, ids[0]!, true)).toBe("ok"); // already pinned: not a new pin
    expect(pinRun(dir, "nope", true)).toBe("gone");
    for (const id of ids) pinRun(dir, id, false);
    clearRuns(dir);
  });
});

describe("console only matching lines", () => {
  const span = (text: string, c?: string) => ({ text, c });
  test("keeps whole matching lines and their colour, ignoring case", () => {
    const out = keepLines([span("ok a\nERR b\n", "r"), span("fine\nerr c"), span("!\n", "g")], "err");
    expect(out.map((s) => s.text).join("")).toBe("ERR b\nerr c!\n");
    expect(out[0]!.c).toBe("r");
  });
  test("a line split across spans matches as one, and nothing matching leaves nothing", () => {
    expect(keepLines([span("an er"), span("ror here\nno\n")], "error").map((s) => s.text).join("")).toBe("an error here\n");
    expect(keepLines([span("a\nb\n")], "zzz")).toEqual([]);
  });
});

describe("console first error line", () => {
  const at = (t: string) => { const h = firstErrorLine(t); return h && t.slice(h.start, h.end); };
  test("finds the first line that reads like an error", () => {
    expect(at("building\nwarning: unused\nerror[E0425]: cannot find x\nerror: aborting\n")).toBe("error[E0425]: cannot find x");
    expect(at("ok\nnpm ERR! code ELIFECYCLE")).toBe("npm ERR! code ELIFECYCLE");
    expect(at("a\n FAIL src/a.test.ts\n")).toBe(" FAIL src/a.test.ts");
  });
  test("a clean summary is not an error, and clean output has none", () => {
    expect(at("Done: 0 errors, 2 warnings\nno failures\n")).toBeNull();
    expect(at("")).toBeNull();
    expect(at("all good\n")).toBeNull();
  });
});

describe("console marked lines", () => {
  const text = "start\nretry\nok\nretry\nend";
  test("a line is told apart from identical ones before it, and found again", () => {
    const first = lineAt(text, 8)!;
    const second = lineAt(text, 18)!;
    expect(first).toEqual({ text: "retry", nth: 0 });
    expect(second).toEqual({ text: "retry", nth: 1 });
    expect(findLine(text, second)).toEqual({ start: 15, end: 20 });
    expect(findLine(text, first)).toEqual({ start: 6, end: 11 });
  });
  test("blank lines and the very start are handled; a vanished or thinned-out line degrades", () => {
    expect(lineAt("a\n\nb", 2)).toBeNull();
    expect(lineAt("\nfirst", 0)).toBeNull();
    expect(lineAt("first\nb", 0)).toEqual({ text: "first", nth: 0 });
    expect(findLine("x\ny", { text: "gone", nth: 0 })).toBeNull();
    expect(findLine("retry\nok", { text: "retry", nth: 3 })).toEqual({ start: 0, end: 5 });
  });
});

describe("console find", () => {
  test("finds every match, ignoring case, without overlap", () => {
    expect(findAll("Error: error ERROR", "error")).toEqual([0, 7, 13]);
    expect(findAll("aaaa", "aa")).toEqual([0, 2]);
    expect(findAll("abc", "")).toEqual([]);
  });
  test("a match that runs across two coloured spans is cut at the span edge and keeps its index", () => {
    const starts = findAll("ab cd", "b c"); // 1..4, across the spans "ab " and "cd"
    expect(markPieces("ab ", 0, starts, 3)).toEqual([{ text: "a", hit: -1 }, { text: "b ", hit: 0 }]);
    expect(markPieces("cd", 3, starts, 3)).toEqual([{ text: "c", hit: 0 }, { text: "d", hit: -1 }]);
  });
  test("a span without a match comes back whole", () => {
    expect(markPieces("plain", 10, [0, 20], 2)).toEqual([{ text: "plain", hit: -1 }]);
  });
});

describe("console finish notice", () => {
  test("a long finish flags the run unseen and announces it once", async () => {
    const seen: Run[] = [];
    onRunFinish((r) => seen.push(r));
    const r = startRun(dir, "echo done", "p1", 0);
    if (typeof r === "string") throw new Error(r);
    const done = await finish(r.id);
    expect(done.unseen).toBe(true);
    expect(seen.map((x) => x.id)).toEqual([done.id]);
    expect(pendingRuns(dir).map((x) => x.id)).toEqual([done.id]);
    markSeen(dir);
    expect(pendingRuns(dir)).toEqual([]);
    onRunFinish(null);
    clearRuns(dir);
  });
  test("a quick finish is not announced", async () => {
    const seen: Run[] = [];
    onRunFinish((r) => seen.push(r));
    const r = startRun(dir, "echo quick", "p1", 10 * 60_000);
    if (typeof r === "string") throw new Error(r);
    const done = await finish(r.id);
    expect(done.unseen).toBe(false);
    expect(seen).toEqual([]);
    expect(pendingRuns(dir)).toEqual([]);
    onRunFinish(null);
    clearRuns(dir);
  });
  test("the note carries the exit code and the last line printed", () => {
    const mk = (exit: number | null, output: string): Run => ({ id: "x", cwd: dir, paneId: "p1", command: "c", started: 0, ended: 1, exit, output, cut: 0, pendingCr: false, unseen: false, label: "", pinned: false, stop: () => {}, interrupt: () => {}, input: () => {} });
    expect(finishNote(mk(0, "one\ntwo\n"))).toBe("two");
    expect(finishNote(mk(3, "boom\n"))).toBe("exit 3: boom");
    expect(finishNote(mk(0, ""))).toBe("(no output)");
    expect(finishNote(mk(0, "x".repeat(500)), 40)).toMatch(/…$/);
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

describe("console share links", () => {
  const run = (output: string): Run => ({ cwd: dir, id: "abcd1234", command: "echo hi", output, ended: 1, exit: 0 }) as Run;
  test("a link serves a copy of the output as plain text, until it expires", async () => {
    const { createLink, handleShare, SHARE_TTL_MS } = await import("../console-share.ts");
    const r = run("hello\n");
    const link = createLink(r, "echo-hi.txt", 1000);
    const get = (t: string, now: number, method = "GET") => handleShare(new Request(`http://x/s/${t}`, { method }), new URL(`http://x/s/${t}`), now)!;
    r.output = "changed later";
    const ok = get(link.token, 1000 + SHARE_TTL_MS - 1);
    expect(await ok.text()).toBe("hello\n");
    expect(ok.headers.get("content-type")).toContain("text/plain");
    expect(ok.headers.get("x-content-type-options")).toBe("nosniff");
    expect(get(link.token, 1000 + SHARE_TTL_MS).status).toBe(404);
    expect(handleShare(new Request("http://x/s/short"), new URL("http://x/s/short"))).toBeNull();
  });
  test("making a new link or revoking removes the old one, and tokens are not reused", async () => {
    const { createLink, linkFor, revokeLinks } = await import("../console-share.ts");
    const r = run("x");
    const a = createLink(r, "a.txt");
    const b = createLink(r, "a.txt");
    expect(b.token).not.toBe(a.token);
    expect(linkFor(dir, r.id)?.token).toBe(b.token);
    expect(revokeLinks(dir, r.id)).toBe(1);
    expect(linkFor(dir, r.id)).toBeNull();
  });
});

describe("console run labels", () => {
  test("a label is kept with the run, shown in its summary and can be taken away", async () => {
    const r = startRun(dir, "echo labelled");
    if (typeof r === "string") throw new Error(r);
    const done = await finish(r.id);
    expect(summary(done).label).toBe("");
    expect(labelRun(dir, r.id, "build step")).toBe(true);
    expect(summary(findRun(dir, r.id)!).label).toBe("build step");
    labelRun(dir, r.id, "");
    expect(summary(findRun(dir, r.id)!).label).toBe("");
    expect(labelRun(dir, "ffffffff", "x")).toBe(false);
  });
});
