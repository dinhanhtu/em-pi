import { describe, expect, test } from "bun:test";
import { groupPanes, groupState } from "../web/src/groupPanes.ts";
import type { Pane } from "../web/src/types.ts";

const pane = (paneId: string, cwd: string, status: Pane["status"] = "idle"): Pane => ({
  paneId, target: `0:1.${paneId}`, session: "s", windowName: "w", command: "omp", cwd, focused: false,
  isOmp: true, agent: "omp", nested: false, busy: false, status, lastChange: 0, preview: "", collabLink: null, pinnedAt: null, mutedUntil: null, watching: false,
});

describe("groupPanes", () => {
  test("panes of one folder come together, and a group sits where its first pane was in the list", () => {
    const groups = groupPanes([pane("%1", "/h/em"), pane("%2", "/h/koufu"), pane("%3", "/h/em"), pane("%4", "/h/koufu"), pane("%5", "/h/em-pi")]);
    expect(groups.map((g) => [g.title, g.panes.map((p) => p.paneId)])).toEqual([
      ["em", ["%1", "%3"]],
      ["koufu", ["%2", "%4"]],
      ["em-pi", ["%5"]],
    ]);
  });
  test("each group counts the panes waiting on you", () => {
    const groups = groupPanes([pane("%1", "/h/em", "attention"), pane("%2", "/h/em"), pane("%3", "/h/em", "attention"), pane("%4", "/h/koufu")]);
    expect(groups.map((g) => g.waiting)).toEqual([2, 0]);
  });
  test("a project's dot is amber if anyone needs you, else red if anything works, else green", () => {
    const groups = groupPanes([
      pane("%1", "/h/a", "working"), pane("%2", "/h/a", "attention"),
      pane("%3", "/h/b", "working"), pane("%4", "/h/b"),
      pane("%5", "/h/c"),
    ]);
    expect(groups.map(groupState)).toEqual(["attention", "working", "idle"]);
  });
  test("two folders with the same last name are told apart by their parent; unique names stay short", () => {
    const groups = groupPanes([pane("%1", "/h/a/app"), pane("%2", "/h/b/app"), pane("%3", "/h/em")]);
    expect(groups.map((g) => g.title)).toEqual(["a/app", "b/app", "em"]);
  });
  test("no panes, no groups", () => {
    expect(groupPanes([])).toEqual([]);
  });
});
