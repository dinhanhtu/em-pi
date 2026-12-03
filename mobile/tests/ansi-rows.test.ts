import { describe, expect, test } from "bun:test";
import { cropColumns, dropColors } from "../ansi-rows.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

describe("cropping coloured text to screen columns", () => {
  test("takes the columns asked for and ends with a reset", () => {
    expect(cropColumns("0123456789", 2, 4)).toBe("2345\x1b[0m");
  });

  test("colour set before the range still applies inside it, and what is after the range is dropped", () => {
    const out = cropColumns("ab\x1b[31mcdef\x1b[0mgh", 3, 2);
    expect(out).toBe("\x1b[31mde\x1b[0m");
    expect(plain(out)).toBe("de");
  });

  test("a wide character counts two columns, and one cut by an edge becomes a space", () => {
    expect(plain(cropColumns("a世b", 0, 3))).toBe("a世");
    expect(plain(cropColumns("a世b", 2, 2))).toBe(" b");
    expect(plain(cropColumns("a世b", 0, 2))).toBe("a ");
  });

  test("a range past the end of the line is just the line", () => {
    expect(plain(cropColumns("short", 0, 80))).toBe("short");
    expect(plain(cropColumns("short", 10, 5))).toBe("");
  });
});

describe("dropping nvim's default colours", () => {
  const FG: [number, number, number] = [224, 226, 234];
  const BG: [number, number, number] = [20, 22, 27];

  test("settings equal to Normal go, the program's own colours stay", () => {
    const row = "\x1b[38;2;224;226;234m\x1b[48;2;20;22;27mtext \x1b[31mred\x1b[38;2;224;226;234m more\x1b[0m";
    expect(dropColors(row, FG, BG)).toBe("text \x1b[31mred more\x1b[0m");
  });

  test("a truecolor setting that differs from Normal is kept, alone or inside a combined sequence", () => {
    expect(dropColors("\x1b[38;2;1;2;3mx", FG, BG)).toBe("\x1b[38;2;1;2;3mx");
    expect(dropColors("\x1b[1;38;2;224;226;234;4mx", FG, BG)).toBe("\x1b[1;4mx");
    expect(dropColors("\x1b[38;2;224;226;234;48;2;9;9;9mx", FG, BG)).toBe("\x1b[48;2;9;9;9mx");
  });

  test("a sequence emptied by this is removed rather than left as a reset, and with no Normal colours nothing changes", () => {
    expect(dropColors("\x1b[48;2;20;22;27mx", null, BG)).toBe("x");
    expect(dropColors("\x1b[48;2;20;22;27mx", null, null)).toBe("\x1b[48;2;20;22;27mx");
  });
});
