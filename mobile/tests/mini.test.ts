import { describe, expect, test } from "bun:test";
import { MINI_H, MINI_W, miniActive, miniAuto, nextMode } from "../web/src/mini.ts";

describe("mini mode auto detection", () => {
  test("a small desktop window turns it on", () => {
    expect(miniAuto(true, 510, 900)).toBe(true);
    expect(miniAuto(true, 1400, 600)).toBe(true);
    expect(miniAuto(true, MINI_W - 1, MINI_H)).toBe(true);
  });

  test("a big desktop window leaves it off", () => {
    expect(miniAuto(true, 1400, 900)).toBe(false);
    expect(miniAuto(true, MINI_W, MINI_H)).toBe(false);
  });

  test("a phone is narrow but never auto-compacts", () => {
    expect(miniAuto(false, 390, 844)).toBe(false);
    expect(miniAuto(false, 390, 400)).toBe(false);
  });
});

describe("mini mode resolution", () => {
  test("auto follows the window", () => {
    expect(miniActive("auto", true)).toBe(true);
    expect(miniActive("auto", false)).toBe(false);
  });

  test("a manual choice wins over the window", () => {
    expect(miniActive("on", false)).toBe(true);
    expect(miniActive("off", true)).toBe(false);
  });
});

describe("the Mini toggle cycle", () => {
  test("auto in a small window pins off, as its hint says; in a large one it pins on", () => {
    expect(nextMode("auto", true)).toBe("off");
    expect(nextMode("auto", false)).toBe("on");
  });

  test("a pinned layout flips off, and off releases back to auto", () => {
    expect(nextMode("on", true)).toBe("off");
    expect(nextMode("off", false)).toBe("auto");
  });
});
