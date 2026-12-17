import { expect, test } from "bun:test";
import { matchOffsets, stepMatch } from "../web/src/match.ts";

test("every occurrence is found, any case, without overlapping", () => {
  expect(matchOffsets("Needle in a needle stack, NEEDLE", "needle")).toEqual([[0, 6], [12, 18], [26, 32]]);
  expect(matchOffsets("aaaa", "aa")).toEqual([[0, 2], [2, 4]]);
});

test("a blank query or text with no match gives nothing", () => {
  expect(matchOffsets("some text", "  ")).toEqual([]);
  expect(matchOffsets("some text", "zzz")).toEqual([]);
});

test("the query is trimmed the way the search trims it", () => {
  expect(matchOffsets("a word here", " word ")).toEqual([[2, 6]]);
});

test("text whose lower-case form changes length is skipped rather than given wrong offsets", () => {
  expect(matchOffsets("İstanbul needle", "needle")).toEqual([]);
});

test("stepping through matches wraps at both ends, and stays at 0 with none", () => {
  expect(stepMatch(2, 1, 3)).toBe(0);
  expect(stepMatch(0, -1, 3)).toBe(2);
  expect(stepMatch(1, 1, 3)).toBe(2);
  expect(stepMatch(0, 1, 0)).toBe(0);
});
