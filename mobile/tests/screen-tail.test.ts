import { describe, expect, test } from "bun:test";
import { trimBlankTail } from "../web/src/screenTail.ts";

describe("trimBlankTail", () => {
  test("drops the empty rows under the prompt, keeping blank rows above it", () => {
    expect(trimBlankTail("one\n\n$ \n\n\n  \n")).toBe("one\n\n$ ");
  });
  test("a row of only colour codes is empty", () => {
    expect(trimBlankTail("$ \n\u001b[0m\n\u001b[48;5;1m  \u001b[0m")).toBe("$ ");
  });
  test("a screen with no text stays empty", () => {
    expect(trimBlankTail("\n\n")).toBe("");
  });
});
