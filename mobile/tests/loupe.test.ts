import { expect, test } from "bun:test";
import { parseAnsi } from "../web/src/ansi.ts";
import { around, locate, splitLines } from "../web/src/loupe.ts";

test("locate gives the line and column of a character offset", () => {
  const text = "ab\ncde\n\nf";
  expect(locate(text, 0)).toEqual({ line: 0, col: 0 });
  expect(locate(text, 4)).toEqual({ line: 1, col: 1 });
  expect(locate(text, 6)).toEqual({ line: 1, col: 3 }); // just past "cde", before its newline
  expect(locate(text, 7)).toEqual({ line: 2, col: 0 }); // the empty line
  expect(locate(text, 8)).toEqual({ line: 3, col: 0 });
  expect(locate(text, 999)).toEqual({ line: 3, col: 1 }); // clamped to the end
  expect(locate(text, -5)).toEqual({ line: 0, col: 0 });
});

test("splitLines cuts coloured spans at line ends and keeps each piece's colour; its lines match locate's", () => {
  const raw = "plain\n\x1b[31mred one\ntwo\x1b[0m end\n\nlast";
  const lines = splitLines(parseAnsi(raw));
  expect(lines.map((l) => l.map((s) => s.text).join(""))).toEqual(["plain", "red one", "two end", "", "last"]);
  expect(lines[1]![0]!.style.fg).toBe("var(--ansi-1)");
  expect(lines[2]!.map((s) => [s.text, s.style.fg])).toEqual([["two", "var(--ansi-1)"], [" end", undefined]]);
  // the plain text the page shows is the spans joined, so an offset found there lands on the same line here
  const shown = parseAnsi(raw).map((s) => s.text).join("");
  expect(locate(shown, shown.indexOf("last")).line).toBe(lines.length - 1);
});

test("around centres on the line and keeps its window full at either end of the text", () => {
  const lines = ["a", "b", "c", "d", "e"].map((t) => [{ text: t, style: {} }]);
  const text = (r: ReturnType<typeof around>) => r.rows.map((l) => l[0]!.text).join("");
  expect([text(around(lines, 2)), around(lines, 2).focus]).toEqual(["bcd", 1]);
  expect([text(around(lines, 0)), around(lines, 0).focus]).toEqual(["abc", 0]);
  expect([text(around(lines, 4)), around(lines, 4).focus]).toEqual(["cde", 2]);
  expect(around(lines.slice(0, 2), 1)).toEqual({ rows: lines.slice(0, 2), focus: 1 });
});
