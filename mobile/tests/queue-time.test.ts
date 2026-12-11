import { describe, expect, test } from "bun:test";
import { dueLabel, editQueuedPrompt, MAX_FILE_AHEAD_MS, nextClock, queuedSchedule, RESET_MARGIN_MS, resetOfferable, whenToAt } from "../web/src/queueTime.ts";

const now = new Date(2026, 11, 5, 10, 0, 0); // local 10:00

describe("reset offerable", () => {
  const t = now.getTime();
  const day = 86_400_000;
  test("without pictures every future reset is offerable", () => {
    expect(resetOfferable((t + 7 * day) / 1000, false, t)).toBe(true);
  });
  test("with pictures a reset inside five days is offerable, one farther is not", () => {
    expect(resetOfferable((t + 2 * day) / 1000, true, t)).toBe(true);
    expect(resetOfferable((t + 5 * day - 2 * RESET_MARGIN_MS) / 1000, true, t)).toBe(true);
    expect(resetOfferable((t + 5 * day) / 1000, true, t)).toBe(false);
    expect(resetOfferable((t + 6 * day) / 1000, true, t)).toBe(false);
  });
  test("the horizon matches what the server refuses once the reset margin is added", () => {
    const resetsAtSec = (t + 5 * day - RESET_MARGIN_MS) / 1000;
    expect(resetOfferable(resetsAtSec, true, t)).toBe(true);
    expect(whenToAt({ kind: "reset", resetsAtSec }, t)).toBeLessThanOrEqual(t + MAX_FILE_AHEAD_MS);
    const farther = (t + 5 * day) / 1000;
    expect(resetOfferable(farther, true, t)).toBe(false);
    expect(whenToAt({ kind: "reset", resetsAtSec: farther }, t)).toBeGreaterThan(t + MAX_FILE_AHEAD_MS);
  });
});

describe("queue times", () => {
  test("a clock time is today when it is still ahead, tomorrow when it has passed or is right now", () => {
    expect(nextClock("10:30", now)).toBe(new Date(2026, 11, 5, 10, 30).getTime());
    expect(nextClock("09:00", now)).toBe(new Date(2026, 11, 6, 9, 0).getTime());
    expect(nextClock("10:00", now)).toBe(new Date(2026, 11, 6, 10, 0).getTime());
  });

  test("a value that is not HH:MM is refused", () => {
    for (const v of ["", "9:00", "24:00", "10:60", "ten"]) expect(nextClock(v, now)).toBeNull();
  });

  test("when idle sends no time, a delay adds its minutes, and a quota reset waits a minute past the reset", () => {
    const t = now.getTime();
    expect(whenToAt({ kind: "idle" }, t)).toBeUndefined();
    expect(whenToAt({ kind: "in", minutes: 30 }, t)).toBe(t + 30 * 60_000);
    expect(whenToAt({ kind: "reset", resetsAtSec: t / 1000 + 3600 }, t)).toBe(t + 3_600_000 + RESET_MARGIN_MS);
    expect(whenToAt({ kind: "reset", resetsAtSec: t / 1000 - 5 }, t)).toBeNull();
  });

  test("the row under a message says when idle, a time today, or a weekday for another day", () => {
    const t = now.getTime();
    expect(dueLabel(t + 400, t)).toBe("when idle");
    expect(dueLabel(t + 3_600_000, t, t)).toMatch(/^at \d/);
    expect(dueLabel(t + 30 * 3_600_000, t, t)).toMatch(/^at [A-Za-z]+ /);
  });

  test("editing a queued item restores At HH:MM for future schedules and idle otherwise", () => {
    const t = now.getTime();
    expect(queuedSchedule(t + 400, t, t)).toEqual({ when: "idle" });
    expect(queuedSchedule(t - 1000, t - 60_000, t)).toEqual({ when: "idle" });
    expect(queuedSchedule(new Date(2026, 11, 5, 14, 5).getTime(), t, t)).toEqual({ when: "clock", hhmm: "14:05" });
  });

  test("editing only asks confirmation when a draft or attached pictures would be discarded", () => {
    expect(editQueuedPrompt("", 0)).toBeNull();
    expect(editQueuedPrompt("draft", 0)).toContain("replace what is in the box");
    expect(editQueuedPrompt("", 2)).toContain("drop the 2 attached pictures");
    expect(editQueuedPrompt("draft", 1)).toContain("replace what is in the box and drop the 1 attached picture");
  });
});
