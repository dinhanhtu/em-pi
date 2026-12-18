import { describe, expect, test } from "bun:test";
import { scrollLeftToShow } from "../web/src/chipScroll.ts";

describe("scrollLeftToShow", () => {
  test("leaves a row alone when the chip is already fully shown", () => {
    expect(scrollLeftToShow(390, 900, 100, 150, 80)).toBeNull();
  });

  test("centres a chip that sits past the right edge", () => {
    expect(scrollLeftToShow(390, 1200, 0, 700, 100)).toBe(555);
  });

  test("stops at the row's end instead of scrolling past it", () => {
    expect(scrollLeftToShow(390, 900, 0, 800, 100)).toBe(510);
  });

  test("stops at the start for a chip cut off on the left of a row scrolled only a little", () => {
    expect(scrollLeftToShow(390, 900, 30, 10, 100)).toBe(0);
  });

  test("a chip half cut off at the right edge is brought in", () => {
    expect(scrollLeftToShow(390, 900, 0, 350, 100)).toBe(205);
  });
});
