import { describe, expect, test } from "bun:test";
import { DEFAULT_REPLY_MODE, REPLY_MODES, withReplyMode } from "../web/src/replyMode.ts";

describe("withReplyMode", () => {
  test("every mode puts one line naming it before the message", () => {
    for (const m of REPLY_MODES) {
      const out = withReplyMode("  fix the build ", m);
      expect(out.startsWith(`[mode: ${m}`)).toBe(true);
      expect(out.endsWith("] fix the build")).toBe(true);
      expect(out).not.toContain("\n");
    }
  });
  test("chat is the default, as AGENTS.md says", () => {
    expect(DEFAULT_REPLY_MODE).toBe("chat");
  });
  test("a slash or bang command and an empty message are left alone", () => {
    expect(withReplyMode("/compact", "routine")).toBe("/compact");
    expect(withReplyMode("!ls", "chat")).toBe("!ls");
    expect(withReplyMode("  ", "explain")).toBe("  ");
  });
});
