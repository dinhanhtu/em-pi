import { describe, expect, test } from "bun:test";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import gitContext, { formatGitContext } from "../extensions/em-git-context.ts";
import mnemopi, { memoryBlock } from "../extensions/em-mnemopi.ts";

type Handler = (event: unknown, ctx: unknown) => unknown;

function fakePi(extra: object = {}) {
  const handlers = new Map<string, Handler>();
  const sent: { message: { customType?: string }; options?: { deliverAs?: string } }[] = [];
  const userMessages: string[] = [];
  const commands: string[] = [];
  const pi = {
    on: (name: string, fn: Handler) => handlers.set(name, fn),
    sendMessage: (message: { customType?: string }, options?: { deliverAs?: string }) => sent.push({ message, options }),
    sendUserMessage: (text: string) => userMessages.push(text),
    registerCommand: (name: string) => commands.push(name),
    ...extra,
  };
  return { pi: pi as unknown as ExtensionAPI, handlers, sent, userMessages, commands };
}

describe("project memory block", () => {
  const at = (day: string) => `2026-12-${day}T10:00:00Z`;

  test("lists the newest fact first and dates each one", () => {
    const block = memoryBlock([
      { content: "Deploys go to New York", timestamp: at("01") },
      { content: "Deploys go to San Francisco", timestamp: at("04") },
    ])!;
    expect(block.indexOf("San Francisco")).toBeLessThan(block.indexOf("New York"));
    expect(block).toContain("(2026-12-04) Deploys go to San Francisco");
    expect(block).toContain("the newer one is current");
  });

  test("a repeated fact appears once, whatever its spacing or case", () => {
    const block = memoryBlock([
      { content: "Use bun  test", timestamp: at("01") },
      { content: "use BUN test\n", timestamp: at("02") },
    ])!;
    expect(block.match(/bun test/gi)).toHaveLength(1);
  });

  test("stops at the budget instead of cutting a fact in half, and is null when nothing fits or exists", () => {
    const facts = Array.from({ length: 20 }, (_, i) => ({ content: `fact number ${i} ${"x".repeat(80)}`, timestamp: at(String(i + 1).padStart(2, "0")) }));
    const block = memoryBlock(facts, 400)!;
    expect(block.split("\n").filter((l) => l.startsWith("•")).every((l) => l.endsWith("x"))).toBe(true);
    expect(block.length).toBeLessThan(900);
    expect(memoryBlock([])).toBeNull();
    expect(memoryBlock([{ content: "y".repeat(500) }], 100)).toBeNull();
  });
});

describe("em-mnemopi host handling", () => {
  test("on omp it registers nothing, so omp's own /memory stays in charge", () => {
    const { pi, handlers, commands } = fakePi({ registerComposerShape: () => {} });
    mnemopi(pi);
    expect(handlers.size).toBe(0);
    expect(commands).toEqual([]);
  });

  test("on pi it registers /memory and the session-start recall", () => {
    const { pi, handlers, commands } = fakePi();
    mnemopi(pi);
    expect(commands).toEqual(["memory"]);
    expect(handlers.has("session_start")).toBe(true);
  });
});

describe("git context", () => {
  test("the snapshot is dated and says how to get the current state", () => {
    const text = formatGitContext("Current branch: main", new Date(2026, 11, 5, 9, 7));
    expect(text).toContain("snapshot at 09:07");
    expect(text).toContain("run git status for the current state");
    expect(text).toContain("Current branch: main");
  });

  test("after compaction it rides along with the next prompt and starts no model turn", async () => {
    const { pi, handlers, sent, userMessages } = fakePi();
    gitContext(pi);
    await handlers.get("session_compact")!({}, {});
    expect(userMessages).toEqual([]);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.options?.deliverAs).toBe("nextTurn");
    expect(sent[0]!.message.customType).toBe("git-context");
  });
});
