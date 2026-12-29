import { afterAll, describe, expect, test } from "bun:test";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lastToolIn, lastToolName, toolNow, toolNowIn } from "../tool-now.ts";
import { parseLine } from "../transcript.ts";

const msg = (role: string, content: unknown, extra = {}) => JSON.stringify({ type: "message", id: Math.random().toString(36).slice(2), timestamp: "t", message: { role, content, ...extra } });
const call = (cmd: string) => msg("assistant", [{ type: "toolCall", name: "bash", arguments: { command: cmd } }]);
const result = msg("toolResult", [{ type: "text", text: "ok" }], { toolName: "bash" });
const say = msg("assistant", [{ type: "text", text: "Done." }]);
const usage = JSON.stringify({ type: "custom", data: 1 });

describe("toolNowIn", () => {
  test("a call with no result after it is running, past lines that are not messages", () => {
    expect(toolNowIn([say, call("bun test"), usage].join("\n"), parseLine)).toEqual({ name: "bash", text: "bun test" });
  });
  test("a result, a reply or an empty log means nothing is running", () => {
    expect(toolNowIn([call("ls"), result].join("\n"), parseLine)).toBeNull();
    expect(toolNowIn([call("ls"), result, say].join("\n"), parseLine)).toBeNull();
    expect(toolNowIn("", parseLine)).toBeNull();
  });
  test("a tool whose arguments are only JSON shows the intent it stated, or nothing, never the JSON", () => {
    const wait = msg("assistant", [{ type: "toolCall", name: "wait", arguments: { i: "Waiting for gradings" } }]);
    const bare = msg("assistant", [{ type: "toolCall", name: "wait", arguments: { jobs: ["a"] } }]);
    expect(toolNowIn(wait, parseLine)).toEqual({ name: "wait", text: "Waiting for gradings" });
    expect(toolNowIn(bare, parseLine)).toEqual({ name: "wait", text: "" });
  });
  test("a long command is cut to one short line", () => {
    const t = toolNowIn(call(`echo ${"x".repeat(300)}`), parseLine)!;
    expect(t.text.length).toBe(90);
    expect(t.text.endsWith("\u2026")).toBe(true);
  });
});

describe("lastToolIn", () => {
  test("names the newest call even after its result and a reply, and null when there is none", () => {
    const edit = msg("assistant", [{ type: "toolCall", name: "edit", arguments: { path: "a.ts" } }]);
    expect(lastToolIn([call("ls"), result, edit, result, say].join("\n"), parseLine)).toBe("edit");
    expect(lastToolIn([say, usage].join("\n"), parseLine)).toBeNull();
    expect(lastToolIn("", parseLine)).toBeNull();
  });
  test("a file's last tool follows the log as it grows", () => {
    const f = join(mkdtempSync(join(tmpdir(), "lasttool-")), "s.jsonl");
    writeFileSync(f, `${call("ls")}\n${result}\n`);
    expect(lastToolName(f, parseLine)).toBe("bash");
    appendFileSync(f, `${msg("assistant", [{ type: "toolCall", name: "read", arguments: { path: "x" } }])}\n`);
    expect(lastToolName(f, parseLine)).toBe("read");
    expect(lastToolName(null, parseLine)).toBeNull();
  });
});

describe("toolNow", () => {
  const dir = mkdtempSync(join(tmpdir(), "toolnow-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  test("reads only the end of a big log and follows it as it grows", () => {
    const f = join(dir, "s.jsonl");
    writeFileSync(f, `${call("old")}\n${"x".repeat(200_000)}\n${call("ls -la")}\n`);
    expect(toolNow(f, parseLine)?.text).toBe("ls -la");
    appendFileSync(f, `${result}\n`);
    expect(toolNow(f, parseLine)).toBeNull();
  });
  test("a missing log or none at all shows nothing", () => {
    expect(toolNow(join(dir, "nope"), parseLine)).toBeNull();
    expect(toolNow(null, parseLine)).toBeNull();
  });
});
