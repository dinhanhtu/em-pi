import { describe, expect, test } from "bun:test";
import { canRetry, canRun, failureText, runLine } from "../web/src/routineLogic.ts";
import type { RoutineRun } from "../web/src/types.ts";

const run = (o: Partial<RoutineRun>): RoutineRun => ({ routine: "r", key: "k", status: "done", manual: false, started: "2026-12-07T09:00:00Z", finished: null, error: null, steps: [], ...o });
const NOW = Date.parse("2026-12-07T09:12:00Z");

describe("routine cards", () => {
  test("a failed run names its step and why, and offers retry", () => {
    const r = run({ status: "failed", finished: "2026-12-07T09:00:00Z", steps: [{ id: "scan", status: "failed", error: "auth: the login was refused" }] });
    expect(runLine(r, NOW)).toBe("failed at scan · 12m ago");
    expect(failureText(r)).toBe("auth: the login was refused");
    expect(canRetry(r) && canRun(r)).toBe(true);
  });

  test("a waiting run points at the question and cannot be started again", () => {
    const r = run({ status: "waiting", steps: [{ id: "scan", status: "done" }, { id: "pick", status: "waiting" }] });
    expect(runLine(r, NOW)).toBe("waiting for you at pick · 12m ago");
    expect(canRun(r) || canRetry(r)).toBe(false);
    expect(failureText(r)).toBeNull();
  });

  test("a finished run can only run again", () => {
    const r = run({ status: "done" });
    expect(runLine(r, NOW)).toBe("done · 12m ago");
    expect(canRun(r)).toBe(true);
    expect(canRetry(r)).toBe(false);
  });
});
