import { describe, expect, test } from "bun:test";
import { editKey, newEdit } from "../tui/line-edit.ts";
import { run } from "./line-run.ts";

describe(". repeats the last change", () => {
  test("a command with a motion, a count or a find is run again where the cursor is", () => {
    expect(run("esc 0 d w .", "a b c d").t).toBe("c d");
    expect(run("esc 0 2 x .", "abcdef").t).toBe("ef");
    expect(run("esc 0 d f , .", "a,b,c").t).toBe("c");
    expect(run("esc 0 r x l .", "abc").t).toBe("xxc");
    expect(run("esc 0 x . .", "abcd").t).toBe("d");
  });

  test("a change that typed text repeats the typing", () => {
    expect(run("esc 0 c w X esc w .", "foo bar").t).toBe("X X");
    expect(run("esc A ! esc .", "hi").t).toBe("hi!!");
    expect(run("esc 0 i - esc l l .", "ab").t).toBe("-a-b");
  });

  test("a quick jk ends the typed text, and the j is not repeated", () => {
    const ed = newEdit("ab");
    let t = "ab";
    for (const k of ["esc", "A", "x", "j", "k"]) t = editKey(ed, t, k, { quickJ: k === "k" }).text;
    expect(t).toBe("abx");
    expect(editKey(ed, t, ".").text).toBe("abxx");
  });

  test("yank, undo, motions and visual commands are not changes; with none made . does nothing", () => {
    expect(run("esc 0 x y w w .", "abc def").t).toBe("bc ef");
    expect(run("esc 0 x u .", "abc").t).toBe("bc");
    expect(run("esc .", "abc").t).toBe("abc");
  });

  test("3. swaps the count: 3x then 2. takes 2, and a bare 3. runs a change that had none three times", () => {
    expect(run("esc 0 3 x 2 .", "abcdefgh").t).toBe("fgh");
    expect(run("esc 0 x 3 .", "abcdef").t).toBe("ef");
    expect(run("esc 0 d w 2 .", "a b c d e").t).toBe("d e");
    expect(run("esc 0 2 d w 1 .", "a b c d e").t).toBe("d e");
    expect(run("esc 0 d 2 w 3 .", "a b c d e f g").t).toBe("f g");
    expect(run("esc 0 r x l 3 .", "abcd").t).toBe("xxxx");
    expect(run("esc 0 ~ 2 .", "abcd").t).toBe("ABCd");
  });

  test("3. repeats typed text three times after i, a, I and A", () => {
    expect(run("esc A a b esc 3 .", "x").t).toBe("xabababab");
    expect(run("esc 0 i - esc 2 .", "ab").t).toBe("---ab");
    expect(run("esc 0 c w X esc w 2 .", "ab cd ef gh").t).toBe("X X gh");
  });

  test(". after a visual change runs it on as many characters from the cursor", () => {
    expect(run("esc 0 v l d .", "abcdef").t).toBe("ef");
    expect(run("esc 0 v e d w .", "foo bar baz").t).toBe("  baz");
    expect(run("esc 0 v l c X esc w .", "ab cd ef").t).toBe("X X ef");
    expect(run("esc 0 v l ~ l l .", "abcdef").t).toBe("ABCDef");
  });

  test(". is one undo step per repeat and cannot end the box", () => {
    const r = run("esc 0 x . u", "abcd");
    expect(r.t).toBe("bcd");
    expect(run("esc 0 c w esc .", "foo bar").out).toBeUndefined();
  });
});

describe("keys that end the box", () => {
  test("Enter sends in every mode", () => {
    for (const seq of ["enter", "esc enter", "esc 0 v enter", "esc R enter"]) expect(run(seq, "hi").out).toBe("send");
  });

  test("pasted characters arriving in normal mode are text, not commands", () => {
    const ed = newEdit("ab");
    editKey(ed, "ab", "esc");
    let t = "ab";
    for (const ch of "dd") t = editKey(ed, t, ch, { pasted: true }).text;
    expect(t).toBe("abdd");
  });
});
