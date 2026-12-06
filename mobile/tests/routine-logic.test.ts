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

import { fileName, neverRun, scheduleLine } from "../web/src/routineLogic.ts";

describe("routines that have not run", () => {
  const k = (name: string, o = {}) => ({ name, description: "", days: [], windows: [], repeat: null, steps: 1, ...o });
  test("only a defined routine without a run is listed, with its schedule", () => {
    expect(neverRun([k("a"), k("b")], [run({ routine: "a" })]).map((x) => x.name)).toEqual(["b"]);
    expect(scheduleLine(k("a", { days: ["mon", "tue"], windows: ["09:00-12:00", "13:00-18:00"], repeat: "2h" }))).toBe("mon,tue · 09:00-12:00 13:00-18:00 · every 2h");
    expect(scheduleLine(k("a"))).toBe("daily");
    expect(fileName("/home/me/.config/em/routines/x.yml")).toBe("x.yml");
  });
});

import { holdLine } from "../web/src/routineLogic.ts";

describe("a routine on hold", () => {
  test("says until when, in local time, or just that it is on hold", () => {
    const d = new Date(2026, 11, 20, 0, 5);
    expect(holdLine({ until: d.toISOString() })).toBe("on hold until Dec 20, 00:05");
    expect(holdLine({ until: null })).toBe("on hold");
    expect(holdLine({ until: "nonsense" })).toBe("on hold");
  });
});
