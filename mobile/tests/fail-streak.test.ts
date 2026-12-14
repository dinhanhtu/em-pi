import { describe, expect, test } from "bun:test";
import { streakNote } from "../web/src/failStreak.ts";

describe("streakNote", () => {
  test("says how many runs failed in a row on a failed run", () => {
    expect(streakNote({ status: "failed", failedInRow: 5 }, false)).toBe("The last 5 runs all failed. Pause below holds the routine until you resume it.");
  });

  test("is silent for a single failure, a run that is not failed, and a routine already held", () => {
    expect(streakNote({ status: "failed" }, false)).toBeNull();
    expect(streakNote({ status: "failed", failedInRow: 1 }, false)).toBeNull();
    expect(streakNote({ status: "running", failedInRow: 4 }, false)).toBeNull();
    expect(streakNote({ status: "failed", failedInRow: 4 }, true)).toBeNull();
  });
});
