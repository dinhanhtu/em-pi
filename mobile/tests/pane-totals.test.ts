import { expect, test } from "bun:test";
import { directPaneTotals, ompPaneTotals } from "../pane-totals.ts";
import type { PaneInfo } from "../tmux.ts";

const pane = { paneId: "%99", pid: 1, cwd: "/x" } as PaneInfo;

test("panes with no session or no tracked agent show no totals", () => {
  expect(ompPaneTotals(null)).toBeNull();
  expect(directPaneTotals(pane, null)).toBeNull();
  expect(directPaneTotals(pane, "omp")).toBeNull();
  expect(directPaneTotals(pane, "gemini")).toBeNull();
});
