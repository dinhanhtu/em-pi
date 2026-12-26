import { describe, expect, test } from "bun:test";
import { ACTIVITY_WINDOW_MS as W, activityBars, activitySummary, subRows, worthShowing } from "../web/src/activityLogic.ts";

const MIN = 60_000;
const now = 100 * MIN;

describe("activityBars", () => {
  test("runs sit along the window that ends now", () => {
    const [a, b] = activityBars([{ from: now - W, to: now - 15 * MIN, s: "idle" }, { from: now - 15 * MIN, to: now, s: "working" }], now);
    expect(a).toEqual({ s: "idle", left: 0, width: 50 });
    expect(b).toEqual({ s: "working", left: 50, width: 50 });
  });
  test("a run of seconds is still wide enough to see, and stays inside the track", () => {
    const [bar] = activityBars([{ from: now - 1000, to: now, s: "attention" }], now);
    expect(bar!.width).toBeGreaterThan(1);
    expect(bar!.left + bar!.width).toBeLessThanOrEqual(100);
  });
});

describe("activitySummary", () => {
  test("time in each status, longest first, leaving out blips", () => {
    expect(activitySummary([{ from: now - 20 * MIN, to: now - 8 * MIN, s: "working" }, { from: now - 8 * MIN, to: now - 2 * MIN, s: "idle" }, { from: now - 2 * MIN, to: now - 2 * MIN + 5000, s: "attention" }], now)).toBe("working 12 min, idle 6 min");
  });
});

describe("worthShowing", () => {
  test("a strip of idle alone is hidden unless a tool is running", () => {
    const idle = [{ from: 0, to: 1, s: "idle" as const }];
    expect(worthShowing(idle, false)).toBe(false);
    expect(worthShowing(idle, true)).toBe(true);
    expect(worthShowing([{ from: 0, to: 1, s: "working" }], false)).toBe(true);
  });
});

describe("subRows", () => {
  test("each sub-agent sits right below the one that spawned it, one level deeper", () => {
    const sub = (id: string, parent: string | null) => ({ id, name: id, parent, working: false });
    const rows = subRows([sub("a", null), sub("c", "b"), sub("b", "a"), sub("d", null)]);
    expect(rows.map((r) => [r.id, r.depth])).toEqual([["a", 0], ["b", 1], ["c", 2], ["d", 0]]);
  });
});
