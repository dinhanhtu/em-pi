import { beforeEach, expect, test } from "bun:test";
import type { AutopilotEntry } from "../autopilot.ts";
import { lastAutopilot, resetLastAutopilot, SHOWN_MS } from "../autopilot-pane.ts";

const NOW = 1_800_000_000_000;
const e = (over: Partial<AutopilotEntry>): AutopilotEntry => ({ at: NOW - 60_000, source: "pane", id: "%1", title: "t", action: "answered", answer: "Yes", why: "w", ...over });
beforeEach(resetLastAutopilot);

test("a pane shows its newest entry only; routine entries and other panes are not its own", () => {
  const log = [e({ at: NOW - 1000, action: "left", answer: undefined, why: "needs you" }), e({}), e({ id: "%2", answer: "No" }), e({ source: "routine", id: "%1" })];
  expect(lastAutopilot("%1", NOW, () => log)).toEqual({ at: NOW - 1000, action: "left", why: "needs you" });
  expect(lastAutopilot("%2", NOW, () => log)).toMatchObject({ answer: "No" });
  expect(lastAutopilot("%3", NOW, () => log)).toBeNull();
});

test("an entry older than the shown hour is history, not the card's note", () => {
  expect(lastAutopilot("%1", NOW, () => [e({ at: NOW - SHOWN_MS - 1 })])).toBeNull();
});
