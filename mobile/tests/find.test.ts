import { describe, expect, test } from "bun:test";
import { findStarts, highlight } from "../web/src/find.ts";

const red = { fg: "red" };
const spans = [{ text: "build ok, ", style: {} }, { text: "ERROR in ", style: red }, { text: "file.ts: error 2", style: {} }];
const joined = spans.map((s) => s.text).join("");
const rendered = (pieces: ReturnType<typeof highlight>) => pieces.map((p) => `${p.hit ? `[${p.hit[0]}:` : ""}${p.text}${p.hit ? "]" : ""}`).join("");

describe("finding text on the screen", () => {
  test("matches ignore case and do not overlap", () => {
    expect(findStarts(joined, "error")).toEqual([10, 28]);
    expect(findStarts("aaaa", "aa")).toEqual([0, 2]);
    expect(findStarts("abc", "")).toEqual([]);
    expect(findStarts("abc", "x")).toEqual([]);
  });

  test("a query is plain text, not a pattern", () => {
    expect(findStarts("a.c abc a+c", ".")).toEqual([1]);
    expect(findStarts("a.c abc a+c", "a+c")).toEqual([8]);
    expect(findStarts("(x) [y]", "(x)")).toEqual([0]);
  });

  test("a character whose lowercase is longer does not shift the offsets", () => {
    const text = "İ error"; // "İ".toLowerCase() is two code units
    for (const at of findStarts(text, "error")) expect(text.slice(at, at + 5).toLowerCase()).toBe("error");
  });
});

describe("marking matches in coloured spans", () => {
  test("no matches leaves the spans alone", () => {
    expect(highlight(spans, [], 0, 0).map((p) => p.text)).toEqual(spans.map((s) => s.text));
    expect(highlight(spans, [], 0, 0).every((p) => !p.hit)).toBe(true);
  });

  test("each match is cut out of its span with that span's colour, and only the current one is marked current", () => {
    const pieces = highlight(spans, findStarts(joined, "error"), 5, 1);
    expect(rendered(pieces)).toBe("build ok, [m:ERROR] in file.ts: [c:error] 2");
    expect(pieces.find((p) => p.text === "ERROR")!.style).toBe(red);
  });

  test("a match that crosses a colour change is cut into one piece per span, all marked", () => {
    const pieces = highlight(spans, findStarts(joined, "in file"), 7, 0);
    expect(rendered(pieces)).toBe("build ok, ERROR [c:in ][c:file].ts: error 2");
  });

  test("pieces always add up to the original text", () => {
    for (const q of ["o", "e", "ERROR", "r", ": e", "build ok, ERROR in file.ts: error 2"]) {
      const pieces = highlight(spans, findStarts(joined, q), q.length, 0);
      expect(pieces.map((p) => p.text).join("")).toBe(joined);
    }
  });

  test("a match in the first or last characters, and back-to-back matches", () => {
    const one = [{ text: "abab", style: {} }];
    expect(rendered(highlight(one, findStarts("abab", "ab"), 2, 0))).toBe("[c:ab][m:ab]");
    expect(rendered(highlight(one, findStarts("abab", "b"), 1, 1))).toBe("a[m:b]a[c:b]");
  });
});
