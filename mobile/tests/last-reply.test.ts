import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { agyLineParser } from "../agy-transcript.ts";
import { claudeLineParser } from "../claude-transcript.ts";
import { lastReply, lastReplyIn, lastReplyPartsIn, MAX_REPLY_MD } from "../last-reply.ts";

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
  test("lastReplyPartsIn preserves markdown lines, tables and callouts while keeping plain collapsed", () => {
    const md = "**Done.**\n\n:::tip Summary\n| a | b |\n|---|---|\n| 1 | 2 |\n:::";
    const pair = lastReplyPartsIn(say(md))!;
    expect(pair.md).toBe(md);
    expect(pair.plain).toContain("**Done.**");
    expect(pair.plain).not.toContain("\n");

    const huge = lastReplyPartsIn(say("x\n".repeat(MAX_REPLY_MD)))!;
    expect(huge.md.length).toBeLessThanOrEqual(MAX_REPLY_MD);
    expect(huge.md.endsWith("\u2026")).toBe(true);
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

describe("a Claude Code log", () => {
  // Claude Code writes each content block of a reply as its own line.
  const line = (type: string, content: unknown, extra: object = {}) => JSON.stringify({ type, uuid: Math.random().toString(36).slice(2), timestamp: "t", message: { role: type, content }, ...extra });
  const parser = claudeLineParser("11111111-2222-3333-4444-555555555555");

  test("the newest text block past tool uses, and not a harness-injected user turn", () => {
    const log = [line("user", "fix it"), line("assistant", [{ type: "text", text: "Fixed the parser." }]), line("assistant", [{ type: "tool_use", id: "t", name: "Bash", input: { command: "ls" } }]), line("user", [{ type: "tool_result", tool_use_id: "t", content: "ok" }])].join("\n");
    expect(lastReplyIn(log, parser)).toBe("Fixed the parser.");
    expect(lastReplyIn(line("user", "<command-name>/clear</command-name>"), parser)).toBeNull();
  });
  test("a sub-agent's reply is not the pane's", () => {
    expect(lastReplyIn(line("assistant", [{ type: "text", text: "from a sub-agent" }], { isSidechain: true }), parser)).toBeNull();
  });
});

describe("an agy log", () => {
  const parser = agyLineParser("sess-1");
  test("reads the newest PLANNER_RESPONSE text past tool-only steps", () => {
    const log = [
      JSON.stringify({ step_index: 1, type: "USER_INPUT", content: "<USER_REQUEST>\nhi\n</USER_REQUEST>" }),
      JSON.stringify({ step_index: 2, type: "PLANNER_RESPONSE", content: "Fixed agy last reply." }),
      JSON.stringify({ step_index: 3, type: "PLANNER_RESPONSE", tool_calls: [{ name: "run_command", args: { CommandLine: "ls" } }] }),
    ].join("\n");
    expect(lastReplyPartsIn(log, parser, '"PLANNER_RESPONSE"')?.plain).toBe("Fixed agy last reply.");
  });
});
