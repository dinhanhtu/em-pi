import { describe, expect, test } from "bun:test";
import { DEFAULT_REPLY_MODE, REPLY_MODES, splitReplyMode, withReplyMode, withoutNoteWords } from "../web/src/replyMode.ts";

describe("withReplyMode", () => {
  test("every mode puts one line naming it before the message", () => {
    for (const m of REPLY_MODES) {
      const out = withReplyMode("  fix the build ", m);
      expect(out.startsWith(`[mode: ${m}`)).toBe(true);
      expect(out.endsWith("] fix the build")).toBe(true);
      expect(out).toContain("answer in English");
      expect(out).not.toContain("\n");
    }
  });
  test("chat is the default, as AGENTS.md says", () => {
    expect(DEFAULT_REPLY_MODE).toBe("chat");
  });
  test("a message that already starts with a note gets the chosen mode's note, not a second one", () => {
    expect(withReplyMode(withReplyMode("yes push it", "chat"), "chat")).toBe(withReplyMode("yes push it", "chat"));
    expect(withReplyMode(withReplyMode("yes push it", "chat"), "explain")).toBe("[mode: explain, answer in English] yes push it");
  });
  test("a slash or bang command and an empty message are left alone", () => {
    expect(withReplyMode("/compact", "routine")).toBe("/compact");
    expect(withReplyMode("!ls", "chat")).toBe("!ls");
    expect(withReplyMode("  ", "explain")).toBe("  ");
  });
});

describe("splitReplyMode", () => {
  test("undoes withReplyMode for every mode, including the tag's own gist", () => {
    for (const m of REPLY_MODES) expect(splitReplyMode(withReplyMode("fix the build", m))).toEqual({ mode: m, body: "fix the build" });
  });
  test("text without a leading note, or with a note mid-text, is returned whole", () => {
    expect(splitReplyMode("fix it [mode: chat]")).toEqual({ mode: null, body: "fix it [mode: chat]" });
    expect(splitReplyMode("[mode: loud] hi")).toEqual({ mode: null, body: "[mode: loud] hi" });
  });
  test("a note behind the @refs of an attached send is still a chip, and the refs stay in the text", () => {
    expect(splitReplyMode("@/home/travis/.cache/em-pi/uploads/a.jpg [mode: chat, under 100 words, answer in English] push")).toEqual({ mode: "chat", body: "@/home/travis/.cache/em-pi/uploads/a.jpg push" });
    expect(splitReplyMode("@a.jpg\n@b.txt\n[mode: routine] do it")).toEqual({ mode: "routine", body: "@a.jpg\n@b.txt\ndo it" });
  });
});

describe("withoutNoteWords", () => {
  test("drops the note's words an agent's suggestion ends on, and nothing a person would mean", () => {
    expect(withoutNoteWords("merged !41, now retarget !42, under 100 words")).toBe("merged !41, now retarget !42");
    expect(withoutNoteWords("push it. Under 100 words, answer in English.")).toBe("push it.");
    expect(withoutNoteWords("write a summary under 100 words of the diff")).toBe("write a summary under 100 words of the diff");
  });
});
