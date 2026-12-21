import { describe, expect, test } from "bun:test";
import { inputRows, MAX_ROWS } from "../tui/input-box.ts";

describe("message box", () => {
  test("a short message is one row led by the prompt", () => {
    expect(inputRows("hello", 40)).toEqual(["› hello"]);
  });

  test("a long message wraps instead of being cut, and no row is wider than the screen", () => {
    const text = "yes that it is the issue i mention in the case we have no others device and pc next to me";
    const rows = inputRows(text, 30);
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.every((r) => [...r].length <= 30)).toBe(true);
    expect(rows.map((r) => r.slice(2)).join(" ")).toBe(text);
  });

  test("an overlong message keeps the newest rows, marking that earlier ones are above", () => {
    const rows = inputRows("word ".repeat(200), 20);
    expect(rows).toHaveLength(MAX_ROWS);
    expect(rows[0]!.startsWith("…")).toBe(true);
  });
});
