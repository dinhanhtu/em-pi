import { describe, expect, test } from "bun:test";
import { groupPanes, groupState, hasSuggestion, holdOrder, nextSuggested, suggestedLabel } from "../web/src/groupPanes.ts";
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
  test("a project counts the idle panes that offer a suggested message, and says so in words", () => {
    const withGhost = (id: string, cwd: string, busy: boolean, ghost?: string | null): Pane => ({ ...pane(id, cwd), busy, ghost });
    const groups = groupPanes([
      withGhost("%1", "/h/a", false, "commit it"), withGhost("%2", "/h/a", false, "push"), withGhost("%3", "/h/a", true, "still typing"),
      withGhost("%4", "/h/b", false, "go on"), withGhost("%5", "/h/b", false, null),
      withGhost("%6", "/h/c", false),
    ]);
    expect(groups.map((g) => g.suggested)).toEqual([2, 1, 0]);
    expect(groups.map(suggestedLabel)).toEqual(["2 suggested messages ready", "a suggested message ready", ""]);
  });
  test("no panes, no groups", () => {
    expect(groupPanes([])).toEqual([]);
  });
});

describe("holdOrder", () => {
  test("a project keeps its chip place when a pane's state would send it to the back of the list", () => {
    const first = groupPanes([pane("%1", "/h/a", "attention"), pane("%2", "/h/b"), pane("%3", "/h/c", "working")]);
    const held = first.map((g) => g.key);
    const later = groupPanes([pane("%2", "/h/b"), pane("%3", "/h/c", "working"), pane("%1", "/h/a", "working")]);
    expect(later.map((g) => g.title)).toEqual(["b", "c", "a"]);
    expect(holdOrder(held, later).map((g) => g.title)).toEqual(["a", "b", "c"]);
  });
  test("a new project goes after the held ones in list order, and a gone one leaves no gap", () => {
    const groups = groupPanes([pane("%1", "/h/n1"), pane("%2", "/h/b"), pane("%3", "/h/n2")]);
    expect(holdOrder(["/h/gone", "/h/b"], groups).map((g) => g.title)).toEqual(["b", "n1", "n2"]);
  });

  test("only an idle pane with text in its box counts as having a suggestion", () => {
    expect(hasSuggestion({ ghost: "commit and push", busy: false })).toBe(true);
    expect(hasSuggestion({ ghost: "commit and push", busy: true })).toBe(false);
    expect(hasSuggestion({ ghost: "", busy: false })).toBe(false);
    expect(hasSuggestion({ ghost: null })).toBe(false);
  });
});

describe("nextSuggested", () => {
  const withGhost = (id: string, cwd: string): Pane => ({ ...pane(id, cwd), ghost: "go on" });
  const chips = groupPanes([withGhost("%1", "/h/a"), pane("%2", "/h/b"), withGhost("%3", "/h/c"), withGhost("%4", "/h/d")]);
  test("walks on to the next project with a suggestion, skipping those without, and wraps round", () => {
    expect(nextSuggested(chips, "/h/a")?.title).toBe("c");
    expect(nextSuggested(chips, "/h/c")?.title).toBe("d");
    expect(nextSuggested(chips, "/h/d")?.title).toBe("a");
  });
  test("with no project picked it starts from the first", () => {
    expect(nextSuggested(chips, null)?.title).toBe("a");
  });
  test("is none when the only suggestion is in the project already shown, or there is none", () => {
    expect(nextSuggested(groupPanes([withGhost("%1", "/h/a"), pane("%2", "/h/b")]), "/h/a")).toBeNull();
    expect(nextSuggested(groupPanes([pane("%1", "/h/a"), pane("%2", "/h/b")]), null)).toBeNull();
  });
});
