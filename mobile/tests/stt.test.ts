import { describe, expect, test } from "bun:test";
import { clean, stillForeign } from "../stt.ts";
import { pick } from "../stt-routes.ts";

const at = (q: string): URL => new URL(`http://x/api/stt${q}`);

describe("stillForeign", () => {
  test("flags text that came back untranslated, not English or its punctuation", () => {
    expect(stillForeign("Xin chào, hôm nay tôi muốn kiểm tra lỗi")).toBe(true);
    expect(stillForeign("Hello, today I want to check the fault in the app - it's \"broken\" (2 times).")).toBe(false);
    expect(stillForeign("")).toBe(false);
  });
});

describe("clean", () => {
  test("drops whisper's bracketed non-speech markers so the box never shows them", () => {
    expect(clean("[BLANK_AUDIO]")).toBe("");
    expect(clean("open the dashboard [music] now")).toBe("open the dashboard now");
  });

  test("squeezes whitespace and trims the leading space whisper writes", () => {
    expect(clean("  hello   there \n")).toBe("hello there");
  });
});

describe("pick", () => {
  test("no engine asked for: tinyasr is preferred over whisper, whisper over gemini", () => {
    expect(pick(at(""), { tinyasr: true, whisper: true, gemini: true })).toBe("tinyasr");
    expect(pick(at(""), { tinyasr: false, whisper: true, gemini: true })).toBe("whisper");
    expect(pick(at(""), { tinyasr: false, whisper: false, gemini: true })).toBe("gemini");
  });

  test("an engine the host cannot run is refused, never quietly swapped", () => {
    expect(pick(at("?engine=gemini"), { tinyasr: true, whisper: true, gemini: false })).toBeNull();
    expect(pick(at("?engine=tinyasr"), { tinyasr: false, whisper: true, gemini: false })).toBeNull();
    expect(pick(at("?engine=whisper"), { tinyasr: true, whisper: true, gemini: false })).toBe("whisper");
  });

  test("an unknown engine name falls back to the host default", () => {
    expect(pick(at("?engine=banana"), { tinyasr: true, whisper: true, gemini: false })).toBe("tinyasr");
  });

  test("nothing set up at all: null", () => {
    expect(pick(at(""), { tinyasr: false, whisper: false, gemini: false })).toBeNull();
  });
});
