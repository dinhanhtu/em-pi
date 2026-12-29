import { afterAll, describe, expect, test } from "bun:test";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { countMessages, countToolCalls, messagesCached, toolCallsCached } from "../pane-tool-calls.ts";

const omp = (role: string, content: unknown) => JSON.stringify({ type: "message", message: { role, content } });
const ompCalls = (n: number) => omp("assistant", Array.from({ length: n }, () => ({ type: "toolCall", name: "bash", arguments: {} })));

describe("countToolCalls", () => {
  test("omp counts each call block of an assistant message, not a result that mentions one", () => {
    const text = [ompCalls(2), omp("toolResult", [{ type: "text", text: 'a "toolCall" in a file' }]), omp("user", "run it"), ompCalls(1)].join("\n");
    expect(countToolCalls("omp", text)).toBe(3);
  });
  test("claude skips sub-agent turns and counts every tool_use of a turn", () => {
    const turn = (side: boolean, n: number) => JSON.stringify({ type: "assistant", isSidechain: side, message: { content: Array.from({ length: n }, () => ({ type: "tool_use", name: "Bash" })) } });
    expect(countToolCalls("claude", [turn(false, 2), turn(true, 5), turn(false, 1)].join("\n"))).toBe(3);
  });
  test("agy counts the calls of planner steps only", () => {
    const step = (type: string, n: number) => JSON.stringify({ type, tool_calls: Array.from({ length: n }, () => ({ name: "run_command" })) });
    expect(countToolCalls("agy", [step("PLANNER_RESPONSE", 3), step("GENERIC", 4), step("PLANNER_RESPONSE", 0)].join("\n"))).toBe(3);
  });
  test("a line that is not JSON counts nothing", () => {
    expect(countToolCalls("omp", '{"type":"message" "toolCall"\n')).toBe(0);
  });
});

describe("countMessages", () => {
  test("omp counts typed prompts and replies with text, not tool results or tool-only turns", () => {
    const text = [omp("user", [{ type: "text", text: "fix it" }]), ompCalls(2), omp("toolResult", [{ type: "text", text: "ok" }]), omp("assistant", [{ type: "thinking" }, { type: "text", text: "done" }]), omp("assistant", [{ type: "text", text: "  " }])].join("\n");
    expect(countMessages("omp", text)).toBe(2);
  });
  test("claude counts prompts (plain or block) and text replies, skipping tool results, meta lines and sub-agent turns", () => {
    const line = (o: object) => JSON.stringify(o);
    const text = [
      line({ type: "user", message: { role: "user", content: "hello" } }),
      line({ type: "assistant", message: { content: [{ type: "text", text: "hi" }] } }),
      line({ type: "assistant", message: { content: [{ type: "tool_use", name: "Bash" }] } }),
      line({ type: "user", message: { content: [{ type: "tool_result", content: "x" }] } }),
      line({ type: "user", isMeta: true, message: { content: "caveat" } }),
      line({ type: "assistant", isSidechain: true, message: { content: [{ type: "text", text: "sub" }] } }),
      line({ type: "user", message: { content: [{ type: "text", text: "thanks" }] } }),
    ].join("\n");
    expect(countMessages("claude", text)).toBe(3);
  });
  test("agy has no counted messages", () => {
    expect(countMessages("agy", JSON.stringify({ type: "PLANNER_RESPONSE", content: "hi" }))).toBe(0);
  });
});

describe("messagesCached", () => {
  const dir = mkdtempSync(join(tmpdir(), "messages-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  test("counts a log in the background and then what is appended; agy and a missing log have none", async () => {
    const file = join(dir, "m.jsonl");
    writeFileSync(file, omp("user", "a") + "\n" + omp("assistant", [{ type: "text", text: "b" }]) + "\n");
    for (let i = 0; i < 100 && messagesCached(file, "omp") !== 2; i++) await Bun.sleep(10);
    expect(messagesCached(file, "omp")).toBe(2);
    appendFileSync(file, omp("user", "c") + "\n");
    for (let i = 0; i < 100 && messagesCached(file, "omp") !== 3; i++) await Bun.sleep(10);
    expect(messagesCached(file, "omp")).toBe(3);
    expect(messagesCached(file, "agy")).toBeNull();
    expect(messagesCached(join(dir, "none.jsonl"), "omp")).toBeNull();
  });
});

describe("toolCallsCached", () => {
  const dir = mkdtempSync(join(tmpdir(), "tool-calls-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  const until = async (read: () => number | null, want: number) => {
    for (let i = 0; i < 100 && read() !== want; i++) await Bun.sleep(10);
    return read();
  };

  test("reads a log in the background, then only what was appended, leaving a half-written line for later", async () => {
    const file = join(dir, "s.jsonl");
    writeFileSync(file, ompCalls(2) + "\n");
    expect(await until(() => toolCallsCached(file, "omp"), 2)).toBe(2);
    const line = ompCalls(3);
    appendFileSync(file, line.slice(0, 20)); // the agent is mid-write
    await Bun.sleep(50);
    expect(toolCallsCached(file, "omp")).toBe(2);
    appendFileSync(file, line.slice(20) + "\n");
    expect(await until(() => toolCallsCached(file, "omp"), 5)).toBe(5);
  });
  test("a log that is missing has no count", () => {
    expect(toolCallsCached(join(dir, "none.jsonl"), "omp")).toBeNull();
    expect(toolCallsCached(null, "omp")).toBeNull();
  });
});
