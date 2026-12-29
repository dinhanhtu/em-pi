import { expect, test } from "bun:test";
import { makePaneStarts, parseElapsed } from "../pane-uptime.ts";

test("ps elapsed time parses in every shape", () => {
  expect(parseElapsed("05:09")).toBe((5 * 60 + 9) * 1000);
  expect(parseElapsed(" 02:03:04 ")).toBe(((2 * 60 + 3) * 60 + 4) * 1000);
  expect(parseElapsed("3-04:05:06")).toBe((((3 * 24 + 4) * 60 + 5) * 60 + 6) * 1000);
  expect(parseElapsed("ELAPSED")).toBeNull();
});

test("a pid is read once, an unknown one stays unknown, and a gone pane's pid is forgotten", async () => {
  const asked: number[][] = [];
  const starts = makePaneStarts(async (pids) => {
    asked.push(pids);
    return new Map(pids.filter((p) => p !== 9).map((p) => [p, 60_000]));
  });
  await starts.refresh([5, 9], 1_000_000);
  expect(starts.of(5)).toBe(940_000);
  expect(starts.of(9)).toBeNull();
  await starts.refresh([5, 9], 2_000_000);
  expect(asked).toEqual([[5, 9]]); // neither is asked again, not even the unknown one
  expect(starts.of(5)).toBe(940_000);
  await starts.refresh([9], 3_000_000);
  await starts.refresh([5, 9], 4_000_000);
  expect(asked.length).toBe(2);
  expect(starts.of(5)).toBe(4_000_000 - 60_000); // pid 5 came back as a new process
});
