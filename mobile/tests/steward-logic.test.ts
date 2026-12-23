import { describe, expect, test } from "bun:test";
import { announce, cardsLeft, deskGlance, deskPlain, deskSummary, glanceParts, needLine, newlyWaiting, openKey, plainReport, sendKey } from "../web/src/stewardLogic.ts";
import type { Pane } from "../web/src/types.ts";

describe("glanceParts", () => {
  test("model, context fill and git, with the tone of a nearly full context", () => {
    const parts = glanceParts({ model: "anthropic/claude-sonnet-5-5", context: { tokens: 950, window: 1000 }, git: { branch: "main", head: null, changed: 3, ahead: 1, behind: 0 } });
    expect(parts.map((p) => p.text)).toEqual(["sonnet-5-5", "context 95%", "main \u00b13 \u21911"]);
    expect(parts[1]!.tone).toBe("bad");
  });
  test("what is not known is left out", () => {
    expect(glanceParts({ model: null, context: undefined, git: null })).toEqual([]);
  });
  test("repeated compactions sit between the context and git; a single one is left out", () => {
    const g = { model: null, context: { tokens: 100, window: 1000 }, git: { branch: "main", head: null, changed: 0, ahead: 0, behind: 0 } };
    expect(glanceParts({ ...g, compactions: { lastHour: 2 } }).map((p) => p.text)).toEqual(["context 10%", "compacted 2\u00d7 in 1h", "main"]);
    expect(glanceParts({ ...g, compactions: { lastHour: 1 } }).map((p) => p.text)).toEqual(["context 10%", "main"]);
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

const pane = (over: Partial<Pane>): Pane => ({
  paneId: "%1", target: "0:1.0", session: "0", windowName: "w", command: "omp", cwd: "/home/u/koufu", focused: false, isOmp: true, agent: "omp", nested: false, busy: false,
  status: "idle", lastChange: 0, preview: "", collabLink: null, pinnedAt: null, mutedUntil: null, watching: false, ...over,
});

describe("steward desk", () => {
  const panes = [
    pane({ paneId: "%1", status: "attention", name: "koufu", lastReply: "Shall I push?" }),
    pane({ paneId: "%2", status: "working", context: { tokens: 950, window: 1000, model: null } }),
    pane({ paneId: "%3", status: "idle", git: { branch: "main", head: null, changed: 0, ahead: 2, behind: 0 } }),
    pane({ paneId: "%4", status: "attention", agent: null, command: "bash" }),
  ];
  test("counts agent panes only, and says what is worth a look", () => {
    const d = deskGlance(panes);
    expect(deskSummary(d)).toBe("1 needs you \u00b7 1 working \u00b7 1 idle");
    expect(deskPlain(d)).toBe("1 pane needs you: koufu. 1 working. Context is getting full in koufu. Not pushed yet: koufu.");
  });
  test("names the panes that began waiting since the last look, and says nothing on the first look", () => {
    const d = deskGlance(panes);
    expect(newlyWaiting(null, d)).toEqual([]);
    expect(newlyWaiting(new Set(["%1"]), d)).toEqual([]);
    expect(newlyWaiting(new Set(), d).map((p) => p.paneId)).toEqual(["%1"]);
  });
  test("a waiting pane's line is what the agent said, else its last screen line", () => {
    expect(needLine(pane({ lastReply: "Shall I push?", preview: "x" }))).toBe("Shall I push?");
    expect(needLine(pane({ preview: "a\nAllow tool? [y/n]\n" }))).toBe("Allow tool? [y/n]");
    expect(needLine(pane({ preview: "Do you want to edit x?\n1. Yes\n2. No" }))).toBe("Do you want to edit x?");
  });
  test("an empty list is said plainly", () => {
    expect(deskSummary(deskGlance([]))).toBe("No agent panes");
    expect(deskPlain(deskGlance([]))).toBe("Nothing needs you.");
  });
});

describe("proposal cards", () => {
  test("a dismissed card leaves the count; a pane id and a project name that match stay two cards", () => {
    const sends = [{ paneId: "%1" }, { paneId: "%2" }];
    expect(cardsLeft(sends, ["%1"], new Set([sendKey("%1")]))).toEqual([sendKey("%2"), openKey("%1")]);
    expect(cardsLeft(sends, ["a"], new Set([sendKey("%1"), sendKey("%2"), openKey("a")]))).toEqual([]);
  });
});
