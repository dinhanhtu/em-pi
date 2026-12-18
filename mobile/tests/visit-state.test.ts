import { beforeEach, describe, expect, test } from "bun:test";
import { forgetKept, keep, keptValue } from "../web/src/visitState.ts";

describe("filters kept for the visit", () => {
  beforeEach(forgetKept);

  test("a list shown again finds the project it was narrowed to", () => {
    expect(keptValue<string | null>("panes.project", null)).toBeNull();
    keep("panes.project", "/home/me/app");
    expect(keptValue<string | null>("panes.project", null)).toBe("/home/me/app");
  });

  test("clearing the filter is kept too, instead of falling back to an older pick", () => {
    keep("panes.project", "/home/me/app");
    keep("panes.project", null);
    expect(keptValue<string | null>("panes.project", "/x")).toBeNull();
  });

  test("each filter has its own place", () => {
    keep("panes.needsOnly", true);
    expect(keptValue("panes.alibabaOnly", false)).toBe(false);
  });

  test("the Projects list narrows on its own, not through the Panes list's filters", () => {
    keep("projects.query", "sah");
    expect(keptValue("panes.query", "")).toBe("");
    expect(keptValue("projects.query", "")).toBe("sah");
  });

  test("the Sessions list keeps how many it loaded with its search, so a match past the first page is still there", () => {
    keep("sessions.query", "old refactor");
    keep("sessions.limit", 300);
    expect(keptValue("sessions.limit", 100)).toBe(300);
    expect(keptValue("projects.query", "")).toBe("");
  });

  test("Alerts and Tasks keep their own search, apart from the other lists", () => {
    keep("alerts.query", "finished");
    keep("alerts.heldOnly", true);
    keep("tasks.query", "auth");
    expect(keptValue("alerts.query", "")).toBe("finished");
    expect(keptValue("tasks.query", "")).toBe("auth");
    expect(keptValue("panes.query", "")).toBe("");
    expect(keptValue("sessions.query", "")).toBe("");
  });

  test("Pinned keeps its search and project apart from the other lists", () => {
    keep("pins.query", "migration");
    keep("pins.project", "koufu");
    expect(keptValue("pins.query", "")).toBe("migration");
    expect(keptValue("pins.project", "all")).toBe("koufu");
    expect(keptValue("sessions.query", "")).toBe("");
    expect(keptValue("projects.query", "")).toBe("");
  });
});
