import { describe, expect, test } from "bun:test";
import { announce, glanceParts, plainReport } from "../web/src/stewardLogic.ts";

describe("glanceParts", () => {
  test("model, context fill and git, with the tone of a nearly full context", () => {
    const parts = glanceParts({ model: "anthropic/claude-sonnet-5-5", context: { tokens: 950, window: 1000 }, git: { branch: "main", head: null, changed: 3, ahead: 1, behind: 0 } });
    expect(parts.map((p) => p.text)).toEqual(["sonnet-5-5", "context 95%", "main \u00b13 \u21911"]);
    expect(parts[1]!.tone).toBe("bad");
  });
  test("what is not known is left out", () => {
    expect(glanceParts({ model: null, context: undefined, git: null })).toEqual([]);
  });
});

describe("announce", () => {
  test("only the end of a run is worth a word", () => {
    expect(announce("working", "attention", "koufu")).toBe("koufu needs you.");
    expect(announce("working", "idle", "koufu")).toBe("koufu finished.");
    expect(announce(null, "idle", "koufu")).toBeNull();
    expect(announce("idle", "attention", "koufu")).toBeNull();
    expect(announce("working", "working", "koufu")).toBeNull();
  });
});

describe("plainReport", () => {
  test("says the marks of the line as words", () => {
    const parts = glanceParts({ model: null, context: { tokens: 620, window: 1000 }, git: { branch: "main", head: null, changed: 3, ahead: 1, behind: 0 } });
    expect(plainReport("koufu", "attention", parts)).toBe("koufu needs you. context 62 percent. main 3 changed 1 to push.");
  });
});
