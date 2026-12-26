import { describe, expect, test } from "bun:test";
import { PaneActivity, WINDOW_MS } from "../pane-activity.ts";

const MIN = 60_000;

describe("PaneActivity", () => {
  test("polls of one status make one run; a change starts the next where the last ended", () => {
    const a = new PaneActivity();
    a.note("p", "idle", 0);
    a.note("p", "idle", 5_000);
    a.note("p", "working", 10_000);
    a.note("p", "working", 15_000);
    expect(a.of("p", 15_000)).toEqual([
      { from: 0, to: 5_000, s: "idle" },
      { from: 5_000, to: 15_000, s: "working" },
    ]);
  });
  test("a silence longer than a poll leaves a hole instead of stretching the old status over it", () => {
    const a = new PaneActivity();
    a.note("p", "working", 0);
    a.note("p", "working", 5_000);
    a.note("p", "working", 10 * MIN);
    a.note("p", "working", 10 * MIN + 5_000);
    expect(a.of("p", 10 * MIN + 5_000)).toEqual([
      { from: 0, to: 5_000, s: "working" },
      { from: 10 * MIN, to: 10 * MIN + 5_000, s: "working" },
    ]);
  });
  test("runs older than the window drop out, and the one that straddles its start is cut", () => {
    const a = new PaneActivity();
    for (let t = 0; t <= WINDOW_MS + 10 * MIN; t += 10_000) a.note("p", t < 5 * MIN ? "working" : "idle", t);
    const now = WINDOW_MS + 10 * MIN;
    const runs = a.of("p", now);
    expect(runs[0]!.from).toBe(now - WINDOW_MS);
    expect(runs.every((g) => g.to >= now - WINDOW_MS)).toBe(true);
    expect(runs.some((g) => g.s === "working")).toBe(false);
  });
  test("a pane that is gone loses its history", () => {
    const a = new PaneActivity();
    a.note("gone", "idle", 0);
    a.note("kept", "idle", 0);
    a.note("kept", "idle", 5_000);
    a.keepOnly(new Set(["kept"]));
    expect(a.of("gone", 0)).toEqual([]);
    expect(a.of("kept", 5_000)).toHaveLength(1);
  });
});
