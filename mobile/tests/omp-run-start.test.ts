import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runStart, runStartIn } from "../omp-run-start.ts";
import { runLength } from "../web/src/logic.ts";

const T = (min: number) => `2026-12-05T10:${String(min).padStart(2, "0")}:00.000Z`;
const at = (min: number) => Date.parse(T(min));
const line = (role: string, min: number, stop?: string) => JSON.stringify({ type: "message", id: `i${min}`, parentId: null, timestamp: T(min), message: { role, content: [{ type: "text", text: "x" }], ...(stop ? { stopReason: stop } : {}) } });
const done = (min: number) => line("assistant", min, "stop");
const tool = (min: number) => line("assistant", min, "toolUse");
const result = (min: number) => line("toolResult", min);
const user = (min: number) => line("user", min);

describe("runStartIn", () => {
  test("the user message that opened the run, not a tool result or tool call inside it", () => {
    const log = [user(1), done(2), user(10), tool(11), result(12), tool(13), result(14)].join("\n");
    expect(runStartIn(log, false)).toBe(at(10));
  });
  test("a message sent while the agent was already working does not move the start", () => {
    expect(runStartIn([done(2), user(10), tool(11), result(12), user(13), tool(14)].join("\n"), false)).toBe(at(10));
  });
  test("a tail that ends before the run began says unknown, never the later message it can see", () => {
    expect(runStartIn([result(12), tool(13), user(14), tool(15)].join("\n"), false)).toBeNull();
  });
  test("the same tail is the answer when it is the whole file: nothing came before the run", () => {
    expect(runStartIn([user(12), tool(13), result(14)].join("\n"), true)).toBe(at(12));
  });
  test("an aborted or failed turn also ends the one before it", () => {
    expect(runStartIn([user(1), line("assistant", 2, "aborted"), user(5), tool(6)].join("\n"), false)).toBe(at(5));
  });
  test("nothing to read gives null", () => {
    expect(runStartIn("", true)).toBeNull();
  });
});

describe("runStart", () => {
  const dir = mkdtempSync(join(tmpdir(), "runstart-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  test("reads a log and follows a new run in it; a missing log has none", () => {
    const f = join(dir, "s.jsonl");
    writeFileSync(f, [user(1), done(2), user(10), tool(11)].join("\n") + "\n");
    expect(runStart(f)).toBe(at(10));
    writeFileSync(f, [user(1), done(2), user(10), done(20), user(30), tool(31), result(32)].join("\n") + "\n");
    expect(runStart(f)).toBe(at(30));
    expect(runStart(join(dir, "gone.jsonl"))).toBeNull();
  });
});

describe("runLength", () => {
  const now = at(59);
  test("just started, minutes, then hours and zero-padded minutes", () => {
    expect(runLength(now - 20_000, now)).toBe("just started");
    expect(runLength(now - 12 * 60_000, now)).toBe("12 min");
    expect(runLength(now - (60 * 60_000 + 5 * 60_000), now)).toBe("1h 05m");
    expect(runLength(now + 60_000, now)).toBe("just started"); // a clock a little behind the phone's
  });
});
