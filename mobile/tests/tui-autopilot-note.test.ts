import { describe, expect, test } from "bun:test";
import { autopilotRows } from "../tui/autopilot-note.ts";
import { paneItems } from "../tui/views.ts";
import type { Pane } from "../web/src/types.ts";

const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const NOW = 1_000_000_000;

describe("autopilotRows", () => {
  test("a pane autopilot has not touched has no rows", () => {
    expect(autopilotRows({}, false, 80, NOW)).toEqual([]);
    expect(autopilotRows({ autopilotIn: null, autopilot: null }, true, 80, NOW)).toEqual([]);
  });

  test("a waiting question counts down in the phone's words, then says autopilot is looking", () => {
    expect(strip(autopilotRows({ autopilotIn: 61_200 }, false, 80, NOW)[0]!)).toContain("Autopilot answers in 1:02 unless you do");
    expect(strip(autopilotRows({ autopilotIn: 0 }, false, 80, NOW)[0]!)).toContain("Autopilot is looking at it");
  });

  test("what autopilot last did names the answer or the reason, and when", () => {
    const answered = strip(autopilotRows({ autopilot: { at: NOW - 120_000, action: "answered", answer: "yes", why: "safe" } }, false, 80, NOW)[0]!);
    expect(answered).toContain("Autopilot answered: yes · 2m");
    const left = strip(autopilotRows({ autopilot: { at: NOW - 5_000, action: "left", why: "it deletes data" } }, false, 80, NOW)[0]!);
    expect(left).toContain("Autopilot left it for you: it deletes data");
  });

  test("a countdown comes before the last action, and the selected card's rows are lit", () => {
    const rows = autopilotRows({ autopilotIn: 5000, autopilot: { at: NOW - 60_000, action: "answered", answer: "1", why: "" } }, true, 60, NOW);
    expect(rows.map(strip).map((r) => r.trim())[0]).toContain("answers in 0:05");
    expect(rows).toHaveLength(2);
  });
});

describe("the pane list", () => {
  test("a card lists the autopilot rows under its title, for a rex pane as for a tmux one", () => {
    const pane = { paneId: "rx:abc123", agent: "omp", status: "attention", busy: false, pinnedAt: null, lastChange: Date.now(), cwd: "/p/em-pi", autopilotIn: 30_000 } as unknown as Pane;
    const text = paneItems([pane], 0, 20, 80, true).map(strip).join("\n");
    expect(text).toContain("Autopilot answers in 0:30 unless you do");
  });
});
