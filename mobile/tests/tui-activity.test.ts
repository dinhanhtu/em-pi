import { describe, expect, test } from "bun:test";
import { activityCells, activityRows } from "../tui/activity.ts";
import { visible } from "../tui/term.ts";

const NOW = 10_000_000;
const MIN = 60_000;
const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

describe("activityCells", () => {
  test("a slice shows the most urgent status that touched it, so a short run is not lost", () => {
    const segs = [{ from: NOW - 30 * MIN, to: NOW - 5 * MIN, s: "idle" as const }, { from: NOW - 16 * MIN, to: NOW - 15.9 * MIN, s: "working" as const }, { from: NOW - 5 * MIN, to: NOW, s: "attention" as const }];
    const cells = activityCells(segs, NOW, 30);
    expect(cells[0]).toBe("idle");
    expect(cells[14]).toBe("working");
    expect(cells[29]).toBe("attention");
  });
  test("time with nothing recorded is empty", () => {
    expect(activityCells([{ from: NOW - 5 * MIN, to: NOW, s: "working" }], NOW, 30).slice(0, 20).every((c) => c === null)).toBe(true);
  });
});

describe("activityRows", () => {
  const pane = {
    activity: [{ from: NOW - 10 * MIN, to: NOW, s: "working" as const }],
    tool: { name: "bash", text: "run the tests" },
    busy: true,
    agent: "omp" as const,
    jobs: [{ kind: "bash", label: "gradings", done: 4, total: 25, elapsed: "19m53s" }],
    subs: [
      { id: "a", name: "reviewer", parent: null, working: true },
      { id: "a--b", name: "checker", parent: "a", working: false },
    ],
  };
  test("lists the tool, the job with its count and the spawn count; sub-agents only on the selected card", () => {
    const off = activityRows(pane, false, 80, NOW).map(strip);
    expect(off[1]).toContain("bash run the tests");
    expect(off[2]).toContain("gradings");
    expect(off[2]).toContain("4/25");
    expect(off[2]).toContain("19m53s");
    expect(off[3]).toContain("omp spawned 2 sub-agents · 1 working");
    expect(off).toHaveLength(4);
    const on = activityRows(pane, true, 80, NOW).map(strip);
    const tree = on.slice(4).map((r) => r.replace(/^│\s{3}/, "").trimEnd());
    expect(tree).toEqual(["● reviewer", "  ○ checker"]);
  });
  test("every row fits the width, and a pane with nothing to show adds no rows", () => {
    for (const on of [false, true]) for (const r of activityRows(pane, on, 40, NOW)) expect(visible(r)).toBeLessThanOrEqual(40);
    expect(activityRows({ activity: [{ from: NOW - 10 * MIN, to: NOW, s: "idle" }], tool: null, busy: false, agent: "omp", jobs: [], subs: [] }, false, 80, NOW)).toEqual([]);
  });
});
