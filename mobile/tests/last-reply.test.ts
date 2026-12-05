import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lastReply, lastReplyIn } from "../last-reply.ts";

const msg = (role: string, content: unknown) => JSON.stringify({ type: "message", id: Math.random().toString(36).slice(2), timestamp: "t", message: { role, content } });
const say = (text: string) => msg("assistant", [{ type: "thinking", text: "" }, { type: "text", text }]);
const call = msg("assistant", [{ type: "toolCall", name: "bash", arguments: { command: "ls" } }]);
const result = msg("toolResult", [{ type: "text", text: "a.txt" }]);
const user = msg("user", [{ type: "text", text: "run the tests" }]);

describe("lastReplyIn", () => {
  test("the newest message with text, past the tool calls and results after it", () => {
    expect(lastReplyIn([user, say("Tests pass."), call, result, call, result].join("\n"))).toBe("Tests pass.");
    expect(lastReplyIn([say("older"), user, say("newer"), call].join("\n"))).toBe("newer");
  });
  test("a message that only calls tools or thinks is not a reply, nor is a user message", () => {
    expect(lastReplyIn([user, call, result].join("\n"))).toBeNull();
    expect(lastReplyIn("")).toBeNull();
  });
  test("whitespace collapses to one line and a long reply is cut with an ellipsis", () => {
    expect(lastReplyIn(say("Done.\n\n  Two  files\nchanged."))).toBe("Done. Two files changed.");
    const long = lastReplyIn(say("word ".repeat(200)))!;
    expect(long.length).toBeLessThanOrEqual(220);
    expect(long.endsWith("\u2026")).toBe(true);
  });
  test("the cut-off first line of a tail that starts mid-file is skipped, not misread", () => {
    expect(lastReplyIn(`xt":"half a line"}]}}\n${say("whole")}`)).toBe("whole");
  });
});

describe("lastReply", () => {
  const dir = mkdtempSync(join(tmpdir(), "reply-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  test("reads a log, follows it as it grows, and has nothing for a missing one", () => {
    const f = join(dir, "s.jsonl");
    writeFileSync(f, `${user}\n${say("first")}\n`);
    expect(lastReply(f)).toBe("first");
    writeFileSync(f, `${user}\n${say("first")}\n${say("second, longer")}\n`);
    expect(lastReply(f)).toBe("second, longer");
    expect(lastReply(join(dir, "gone.jsonl"))).toBeNull();
  });

  test("a reply buried under more than 1 MB of tool results is still found, and a log that grows by tool calls keeps it", () => {
    const f = join(dir, "deep.jsonl");
    const bulk = msg("toolResult", [{ type: "text", text: "x".repeat(200_000) }]);
    writeFileSync(f, `${say("the answer")}\n${Array(8).fill(bulk).join("\n")}\n`);
    expect(lastReply(f)).toBe("the answer");
    writeFileSync(f, `${say("the answer")}\n${Array(8).fill(bulk).join("\n")}\n${call}\n${result}\n`);
    expect(lastReply(f)).toBe("the answer");
    writeFileSync(f, `${say("the answer")}\n${Array(8).fill(bulk).join("\n")}\n${call}\n${result}\n${say("and then this")}\n`);
    expect(lastReply(f)).toBe("and then this");
  });
});
