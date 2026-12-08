import { beforeEach, describe, expect, test } from "bun:test";
import { SESSION_FILTER_KEYS, saveRoutineFilter, validRoutinePick } from "../web/src/sessionFilter.ts";

describe("session routine filter state", () => {
  beforeEach(() => {
    const bag = new Map<string, string>();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => bag.get(k) ?? null,
      setItem: (k: string, v: string) => void bag.set(k, v),
      removeItem: (k: string) => void bag.delete(k),
      clear: () => bag.clear(),
      key: () => null,
      length: 0,
    } as Storage;
  });

  test("validRoutinePick keeps a stored routine only while it exists in loaded sessions", () => {
    expect(validRoutinePick("em-pi-features", ["em-pi-features", "koufu-daily-tasks"])).toBe("em-pi-features");
    expect(validRoutinePick("old-routine", ["em-pi-features"])).toBeNull();
    expect(validRoutinePick("", ["em-pi-features"])).toBeNull();
  });

  test("saveRoutineFilter enables Routines filtering for that routine and resets Open now and agent", () => {
    localStorage.setItem(SESSION_FILTER_KEYS.onlyOpen, "1");
    localStorage.setItem(SESSION_FILTER_KEYS.agent, "claude");
    saveRoutineFilter("koufu-daily-tasks");
    expect(localStorage.getItem(SESSION_FILTER_KEYS.agent)).toBe("all");
    expect(localStorage.getItem(SESSION_FILTER_KEYS.onlyRoutine)).toBe("1");
    expect(localStorage.getItem(SESSION_FILTER_KEYS.routine)).toBe("koufu-daily-tasks");
    expect(localStorage.getItem(SESSION_FILTER_KEYS.onlyOpen)).toBe("0");
  });
});
