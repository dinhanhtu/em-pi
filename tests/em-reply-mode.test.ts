import { describe, expect, test } from "bun:test";
import replyMode, { chip, chips, modeLine, parseMode, startMode } from "../extensions/em-reply-mode.ts";

type Call = (...a: unknown[]) => unknown;

function setup() {
  const on: Record<string, Call> = {};
  let command: { handler: Call; getArgumentCompletions: (p: string) => { value: string }[] } | undefined;
  const status: Array<string | undefined> = [];
  const notes: string[] = [];
  replyMode({
    on: (n: string, f: Call) => (on[n] = f),
    registerCommand: (_n: string, c: typeof command) => (command = c),
  } as never);
  const ctx = {
    ui: { theme: { fg: (c: string, t: string) => `<${c}>${t}` }, setStatus: (_k: string, t?: string) => status.push(t), notify: (m: string) => notes.push(m) },
  };
  const turn = (prompt: string, systemPrompt: string | string[] = ["base"]) => on.before_agent_start!({ prompt, systemPrompt }, ctx);
  return { on, ctx, status, notes, turn, run: async (a: string) => void (await command!.handler(a, ctx)), complete: (p: string) => command!.getArgumentCompletions(p) };
}

describe("helpers", () => {
  test("a routine run starts as routine, a person's session as chat", () => {
    expect(startMode({ EM_ROUTINE: "1" })).toBe("routine");
    expect(startMode({})).toBe("chat");
  });
  test("parseMode takes a name in any case and nothing else", () => {
    expect(parseMode(" Explain ")).toBe("explain");
    expect(parseMode("loud")).toBeUndefined();
  });
  test("the chip is painted with the theme colour of its mode", () => {
    const theme = { fg: (c: string, t: string) => `<${c}>${t}` };
    expect(chip("explain", theme)).toBe("<accent>◆ Explain");
    expect(chip("chat", theme)).toBe("<success>● Chat");
    expect(chip("routine")).toBe("▲ Routine");
  });
  test("the row shows all three modes and paints only the active one", () => {
    const theme = { fg: (c: string, t: string) => `<${c}>${t}` };
    expect(chips("chat", theme)).toBe("◆ Explain  <success>● Chat  ▲ Routine");
    expect(chips("routine")).toBe("◆ Explain  ● Chat  ▲ Routine");
  });
});

describe("the extension", () => {
  test("session start shows the chip and shutdown clears it", () => {
    const { on, ctx, status } = setup();
    on.session_start!({}, ctx);
    on.session_shutdown!({}, ctx);
    expect(status).toEqual(["◆ Explain  <success>● Chat  ▲ Routine", undefined]);
  });

  test("a tag in the message sets the mode and the chip, and adds nothing to the prompt", () => {
    const { turn, status } = setup();
    expect(turn("[mode: explain] why is it slow")).toBeUndefined();
    expect(status.at(-1)).toBe("<accent>◆ Explain  ● Chat  ▲ Routine");
  });

  test("a typed tag becomes the chip in the message, and the mode reaches the model through the system prompt", () => {
    const { on, ctx, turn, status } = setup();
    const typed = on.input!({ source: "interactive", text: "[mode: explain] why is it slow" }, { ...ctx, hasUI: true });
    expect(typed).toEqual({ action: "transform", text: "◆ Explain why is it slow", images: undefined });
    expect(turn("◆ Explain why is it slow")).toEqual({ systemPrompt: ["base", modeLine("explain")] });
    expect(status.at(-1)).toBe("<accent>◆ Explain  ● Chat  ▲ Routine");
    const attached = on.input!({ source: "interactive", text: "@/up/a.png [mode: chat, under 100 words, answer in English] yes" }, { ...ctx, hasUI: true });
    expect(attached).toEqual({ action: "transform", text: "● Chat @/up/a.png yes", images: undefined });
    expect(turn("● Chat hi")).toEqual({ systemPrompt: ["base", modeLine("chat")] }); // chat too: the chip is the only note now
  });

  test("the tag is left for the model where nobody is at the editor, and untagged or tag-only input is untouched", () => {
    const { on, ctx } = setup();
    const tag = "[mode: routine, no text until the final report] go";
    expect(on.input!({ source: "interactive", text: tag }, { ...ctx, hasUI: false })).toEqual({ action: "continue" });
    expect(on.input!({ source: "rpc", text: tag }, { ...ctx, hasUI: true })).toEqual({ action: "continue" });
    expect(on.input!({ source: "interactive", text: "hello" }, { ...ctx, hasUI: true })).toEqual({ action: "continue" });
    expect(on.input!({ source: "interactive", text: "[mode: chat]" }, { ...ctx, hasUI: true })).toMatchObject({ text: "[mode: chat]" });
  });

  test("a mode chosen by hand is told to the model on a message that has no tag, except chat", async () => {
    const { turn, run, status } = setup();
    expect(turn("hello")).toBeUndefined();
    await run("routine");
    expect(status.at(-1)).toBe("◆ Explain  ● Chat  <warning>▲ Routine");
    expect(turn("hello")).toEqual({ systemPrompt: ["base", modeLine("routine")] });
    await run("chat");
    expect(turn("hello")).toBeUndefined();
  });

  test("upstream pi's single-string system prompt gets the line appended as a string", async () => {
    const { turn, run } = setup();
    await run("explain");
    expect(turn("hello", "base")).toEqual({ systemPrompt: `base\n\n${modeLine("explain")}` });
  });

  test("a tag overrides the chosen mode for that message and then stays", async () => {
    const { turn, run } = setup();
    await run("routine");
    expect(turn("[mode: chat, under 100 words] hi")).toBeUndefined();
    expect(turn("next")).toBeUndefined();
  });

  test("/mode with no argument steps to the next mode; a bad word is refused", async () => {
    const { run, status, notes } = setup();
    await run("");
    expect(status.at(-1)).toBe("◆ Explain  ● Chat  <warning>▲ Routine");
    await run("");
    expect(status.at(-1)).toBe("<accent>◆ Explain  ● Chat  ▲ Routine");
    await run("sideways");
    expect(notes.at(-1)).toBe("Usage: /mode explain | chat | routine");
    expect(status).toHaveLength(2);
  });

  test("completions offer the modes that start with what is typed", () => {
    const { complete } = setup();
    expect(complete("r").map((c) => c.value)).toEqual(["routine"]);
    expect(complete("").map((c) => c.value)).toEqual(["explain", "chat", "routine"]);
  });
});
