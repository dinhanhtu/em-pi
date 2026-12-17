import { describe, expect, test } from "bun:test";
import { findRunPane, formatDuration, historyLines, outputLines, type RoutineHistoryRun } from "../tui/routine-history.ts";
import type { OpenSession, Pane } from "../web/src/types.ts";

const stripAnsi = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

describe("routine-history", () => {
  test("formatDuration formats seconds, minutes, and hours", () => {
    expect(formatDuration(45_000)).toBe("45s");
    expect(formatDuration(125_000)).toBe("2m5s");
    expect(formatDuration(3_660_000)).toBe("1h1m");
    expect(formatDuration(-1)).toBe("—");
  });

  test("historyLines renders runs with status, duration, and cost", () => {
    const runs: RoutineHistoryRun[] = [
      { key: "run-1", routine: "nightly", status: "done", manual: false, started: "2026-12-17T08:00:00Z", finished: "2026-12-17T08:01:01Z", error: null, steps: [], usage: { cost: 0.042 } },
      { key: "run-2", routine: "nightly", status: "failed", manual: false, started: "2026-12-17T08:05:00Z", finished: null, error: "boom", steps: [] },
    ];
    const lines = historyLines("nightly", runs, 0, 80).map(stripAnsi);
    expect(lines[0]).toContain("nightly · 2 runs");
    expect(lines.some((l) => l.includes("✓ done") && l.includes("run-1") && l.includes("1m1s") && l.includes("$0.042"))).toBe(true);
    expect(lines.some((l) => l.includes("✗ fail") && l.includes("run-2"))).toBe(true);
  });

  test("outputLines renders markdown preview vs raw mode", () => {
    const steps = [{ step: "summarize", status: "done", output: "# Title\n\n- **item**" }];
    const md = outputLines("nightly", "run-1", steps, true, 80);
    const raw = outputLines("nightly", "run-1", steps, false, 80);
    expect(stripAnsi(md[0]!)).toContain("MD");
    expect(stripAnsi(raw[0]!)).toContain("RAW");
    expect(raw.map(stripAnsi).some((l) => l.includes("# Title"))).toBe(true);
    expect(md.map(stripAnsi).some((l) => l.includes("• item"))).toBe(true);
  });

  test("findRunPane resolves direct paneId or openSessions", () => {
    const panes = [{ paneId: "%1", name: "worker", cwd: "/tmp/app" }] as Pane[];
    const open = new Map<string, OpenSession>([["sess-1", { paneId: "%1", label: "worker" } as OpenSession]]);
    expect(findRunPane([{ step: "s1", id: "sess-1" }], open, panes)).toEqual({ paneId: "%1", title: "worker" });
    expect(findRunPane([{ step: "s1", id: "missing", paneId: "%1" }], new Map(), panes)).toEqual({ paneId: "%1", title: "worker" });
    expect(findRunPane([{ step: "s1", id: "missing" }], new Map(), panes)).toBeNull();
  });
});
