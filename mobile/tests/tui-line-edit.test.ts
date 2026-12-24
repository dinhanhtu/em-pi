import { describe, expect, test } from "bun:test";
import { run, typed } from "./line-run.ts";

describe("arrow keys in the message box", () => {
  test("left and right move the cursor, and typing lands there", () => {
    expect(run(`${typed("helo")} left l`).t).toBe("hello");
    expect(run(`${typed("ab")} left left X`).t).toBe("Xab");
    expect(run(`${typed("ab")} right right right Y`).t).toBe("abY");
  });

  test("Home, End, Delete and Backspace work at the cursor", () => {
    expect(run(`${typed("abc")} home delete`).t).toBe("bc");
    expect(run(`${typed("abc")} home X end Y`).t).toBe("XabcY");
    expect(run(`${typed("abc")} left backspace`).t).toBe("ac");
  });

  test("Ctrl-W cuts the word before the cursor and Ctrl-Left jumps a word", () => {
    expect(run("ctrl-w", "one two").t).toBe("one ");
    expect(run("ctrl-left X", "one two").t).toBe("one Xtwo");
  });

  test("an insert is one undo step", () => {
    expect(run(`${typed("abc")} esc u`).t).toBe("");
  });
});

describe("vim normal mode in the message box", () => {
  test("Esc goes to normal with the cursor on the last character; w, b and e move by word", () => {
    expect(run("esc x", "foo bar").t).toBe("foo ba");
    expect(run("esc 0 w x", "foo bar baz").t).toBe("foo ar baz");
    expect(run("esc b x", "foo bar baz").t).toBe("foo bar az");
    expect(run("esc 0 e x", "foo bar").t).toBe("fo bar");
    expect(run("esc 0 w x", "foo.bar").t).toBe("foobar");
  });

  test("a stray Esc keeps a typed message; with nothing typed it leaves the box", () => {
    expect(run("esc esc esc", "keep me").t).toBe("keep me");
    expect(run("esc esc", "keep me").out).toBeUndefined();
    expect(run("esc", "").out).toBe("leave");
  });

  test("dw, cw, db, d$, D and dd take the text they cross", () => {
    expect(run("esc 0 d w", "foo bar").t).toBe("bar");
    expect(run("esc 0 c w X esc", "foo bar").t).toBe("X bar");
    expect(run("esc d b", "foo bar").t).toBe("foo r");
    expect(run("esc 0 l d $", "foo bar").t).toBe("f");
    expect(run("esc 0 w D", "foo bar").t).toBe("foo ");
    expect(run("esc d d", "foo bar").t).toBe("");
    expect(run("esc 0 d 2 w", "a b c").t).toBe("c");
    expect(run("esc 0 2 d w", "a b c").t).toBe("c");
  });

  test("text objects: diw, daw and ciw", () => {
    expect(run("esc 0 w d i w", "foo bar baz").t).toBe("foo  baz");
    expect(run("esc 0 w d a w", "foo bar baz").t).toBe("foo baz");
    expect(run("esc 0 w c i w X esc", "foo bar baz").t).toBe("foo X baz");
  });

  test("f, t, ; and , find a character on the line", () => {
    expect(run("esc 0 f , x", "a,b,c").t).toBe("ab,c");
    expect(run("esc 0 f , ; x", "a,b,c").t).toBe("a,bc");
    expect(run("esc 0 f , ; , x", "a,b,c").t).toBe("ab,c");
    expect(run("esc 0 d t ,", "a,b,c").t).toBe(",b,c");
    expect(run("esc d F ,", "a,b,c").t).toBe("a,bc");
  });

  test("x, X, s, S, ~ and counts", () => {
    expect(run("esc 0 2 x", "abcd").t).toBe("cd");
    expect(run("esc X", "abcd").t).toBe("abd");
    expect(run("esc 0 s Z esc", "abc").t).toBe("Zbc");
    expect(run("esc S Z esc", "abc").t).toBe("Z");
    expect(run("esc 0 3 ~", "abcd").t).toBe("ABCd");
  });

  test("I and A insert at the first word and the end; a goes after the cursor", () => {
    expect(run("esc I X esc", "  foo").t).toBe("  Xfoo");
    expect(run("esc 0 A X esc", "foo").t).toBe("fooX");
    expect(run("esc 0 a X esc", "foo").t).toBe("fXoo");
  });

  test("u undoes and Ctrl-R redoes", () => {
    expect(run("esc 0 x u", "abc").t).toBe("abc");
    expect(run("esc 0 x u ctrl-r", "abc").t).toBe("bc");
    expect(run("esc 0 d w u", "foo bar").t).toBe("foo bar");
  });
});

describe("replace, visual, copy and paste", () => {
  test("r replaces the character, and R types over the text with Backspace giving it back", () => {
    expect(run("esc 0 r x", "abc").t).toBe("xbc");
    expect(run("esc 0 2 r x", "abc").t).toBe("xxc");
    expect(run("esc 0 R 1 2", "abc").t).toBe("12c");
    expect(run("esc 0 R 1 2 backspace", "abc").t).toBe("1bc");
    expect(run("esc 0 R 1 2 3 4 esc", "abc").t).toBe("1234");
  });

  test("y copies for the clipboard and p/P paste it after or before the cursor", () => {
    const r = run("esc 0 y w $ p", "foo bar");
    expect(r.yanked).toEqual(["foo "]);
    expect(r.t).toBe("foo barfoo ");
    expect(run("esc 0 y w P", "foo bar").t).toBe("foo foo bar");
    expect(run("esc 0 y y $ p", "ab").t).toBe("abab");
    expect(run("p", "ab", "ZZ").t).toBe("abp"); // insert mode types the letter
    expect(run("esc p", "ab", "ZZ").t).toBe("abZZ");
  });

  test("x and d fill the register that p uses", () => {
    expect(run("esc 0 d w $ p", "foo bar").t).toBe("barfoo ");
  });

  test("v marks, motions extend, y copies and leaves visual mode", () => {
    const r = run("esc 0 v e y", "foo bar");
    expect(r.yanked).toEqual(["foo"]);
    expect(r.ed.mode).toBe("normal");
    expect(r.t).toBe("foo bar");
    expect(run("esc 0 v e d", "foo bar").t).toBe(" bar");
    expect(run("esc 0 v e c X esc", "foo bar").t).toBe("X bar");
    expect(run("esc 0 l v l o h d", "abcd").t).toBe("d");
    expect(run("esc 0 w v i w d", "foo bar baz").t).toBe("foo  baz");
  });

  test("p in visual mode replaces the selection with the register", () => {
    expect(run("esc 0 y w w v e p", "foo bar").t).toBe("foo foo ");
    expect(run("esc 0 v e y $ v p", "foo bar").t).toBe("foo bafoo");
  });

  test("v, ~ and U change the case of the selection; V selects the whole line", () => {
    expect(run("esc 0 v l U", "abc").t).toBe("ABc");
    expect(run("esc V d", "abc").t).toBe("");
  });

  test("Esc leaves visual mode without changing anything", () => {
    const r = run("esc 0 v l esc", "abc");
    expect(r.ed.mode).toBe("normal");
    expect(r.t).toBe("abc");
  });
});
