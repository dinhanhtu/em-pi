import { describe, expect, test } from "bun:test";
import transcriptMode, { present } from "../extensions/em-transcript-mode.ts";

describe("present", () => {
  test("folds ordinary tool calls, keeps edits, writes and failures open, ignores other blocks", () => {
    expect(present({ type: "toolCall", toolName: "bash" })).toBe("compact");
    expect(present({ type: "toolCall", toolName: "read" })).toBe("compact");
    expect(present({ type: "toolCall", toolName: "edit" })).toBe("full");
    expect(present({ type: "toolCall", toolName: "write" })).toBe("full");
    expect(present({ type: "toolCall", toolName: "bash", isError: true })).toBe("full");
    expect(present({ type: "message" })).toBeUndefined();
    expect(present({ type: "event" })).toBeUndefined();
  });
});

describe("transcript command", () => {
  function setup() {
    let presenter: ((b: { type: string; toolName?: string }) => unknown) | undefined;
    let command: { handler: (a: string, c: unknown) => Promise<void> } | undefined;
    const notes: string[] = [];
    const pi = {
      registerTranscriptPresenter: (f: typeof presenter) => (presenter = f),
      registerCommand: (_n: string, c: typeof command) => (command = c),
    };
    transcriptMode(pi as never);
    const ctx = { ui: { notify: (m: string) => notes.push(m) } };
    return { presenter: () => presenter!, run: (a: string) => command!.handler(a, ctx), notes };
  }

  test("presenter stays silent until the mode is on", () => {
    const { presenter } = setup();
    expect(presenter()({ type: "toolCall", toolName: "bash" })).toBeUndefined();
  });

  test("a bad argument is refused and leaves the mode off", async () => {
    const { run, notes, presenter } = setup();
    await run("sideways");
    expect(notes).toEqual(["Usage: /transcript [on|off]"]);
    expect(presenter()({ type: "toolCall", toolName: "bash" })).toBeUndefined();
  });

  test("on a host without transcript presenters nothing is registered", () => {
    let registered = false;
    transcriptMode({ registerCommand: () => (registered = true) } as never);
    expect(registered).toBe(false);
  });
});
