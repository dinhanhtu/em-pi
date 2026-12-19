import { describe, expect, test } from "bun:test";
import { termKey } from "../term-keys.ts";

describe("keys offered for a shell's terminal", () => {
  test("named keys, Ctrl and Alt combinations and F1-F12 are sent as key names", () => {
    for (const key of ["Escape", "Tab", "BTab", "Up", "PageDown", "C-d", "C-z", "M-b", "F1", "F12"]) expect(termKey({ key })).toEqual({ named: key });
  });

  test("a few punctuation marks are typed as they are, one character at a time", () => {
    for (const text of ["~", "|", "/", "\\", "-", "_", "$", "&", "{"]) expect(termKey({ text })).toEqual({ literal: text });
  });

  test("anything else is refused: other function keys, option-looking names, words, control bytes, wrong types", () => {
    for (const body of [{ key: "F13" }, { key: "F0" }, { key: "-t" }, { key: "C-1" }, { key: "C-C" }, { key: "Enter; rm -rf ~" }, { key: 5 }, { text: "ls" }, { text: "\x03" }, { text: "" }, { text: ["~"] }, {}, null]) {
      expect(termKey(body as never)).toBeNull();
    }
  });

  test("a command line is one line of printable text, not blank, not over the length limit", () => {
    expect(termKey({ line: "git status -sb" })).toEqual({ line: "git status -sb" });
    expect(termKey({ line: "echo 'héllo' | wc -c" })).toEqual({ line: "echo 'héllo' | wc -c" });
    expect(termKey({ draft: "ls -la" })).toEqual({ draft: "ls -la" });
    for (const draft of ["", "  ", "a\nb", "a\x03", 5]) expect(termKey({ draft } as never)).toBeNull();
    for (const line of ["", "   ", "a\nb", "a\rb", "a\x03", "a\x1b[A", "x".repeat(4001), 5, null]) expect(termKey({ line } as never)).toBeNull();
  });
});
