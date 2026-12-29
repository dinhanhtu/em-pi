import { afterAll, describe, expect, test } from "bun:test";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { countToolCalls, toolCallsCached } from "../pane-tool-calls.ts";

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
