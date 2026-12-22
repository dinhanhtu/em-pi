import { describe, expect, test } from "bun:test";
import { stepProject, swipeStep } from "../web/src/swipeProject.ts";

describe("what counts as a swipe", () => {
  test("a quick, long, mostly sideways drag steps; left is next, right is back", () => {
    expect(swipeStep(-140, 20, 250, 300, 390)).toBe(1);
    expect(swipeStep(140, -30, 250, 100, 390)).toBe(-1);
  });
  test("a scroll, a short or slow drag, and a drag from the screen edge do not", () => {
    expect(swipeStep(-100, 90, 250, 300, 390)).toBe(0);
    expect(swipeStep(-60, 0, 250, 300, 390)).toBe(0);
    expect(swipeStep(-140, 0, 900, 300, 390)).toBe(0);
    expect(swipeStep(140, 0, 250, 10, 390)).toBe(0);
    expect(swipeStep(-140, 0, 250, 380, 390)).toBe(0);
  });
});

describe("which project a swipe lands on", () => {
  const keys = ["/a", "/b", "/c"];
  test("All projects sits before the first chip and the walk follows the row", () => {
    expect(stepProject(keys, null, 1)).toBe("/a");
    expect(stepProject(keys, "/a", 1)).toBe("/b");
    expect(stepProject(keys, "/b", -1)).toBe("/a");
    expect(stepProject(keys, "/a", -1)).toBeNull();
  });
  test("it stops at both ends instead of wrapping", () => {
    expect(stepProject(keys, "/c", 1)).toBeUndefined();
    expect(stepProject(keys, null, -1)).toBeUndefined();
  });
  test("a project that is no longer listed has no neighbours", () => {
    expect(stepProject(keys, "/gone", 1)).toBeUndefined();
  });
});
