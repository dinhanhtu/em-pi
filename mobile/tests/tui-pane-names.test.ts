import { expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { paneItems } from "../tui/views.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (name: string | null): Pane =>
  ({ paneId: "rx:a1", agent: "omp", busy: false, status: "idle", ghost: null, name, cwd: "/w/em-pi", pinnedAt: null, watching: false, lastChange: Date.now() }) as unknown as Pane;

test("a named pane is titled by its name with its project beside it; an unnamed one by its project alone", () => {
  const [named] = paneItems([pane("steward")], 0, 4, 100).map(plain);
  expect(named).toMatch(/steward\s+em-pi · omp/);
  const [unnamed] = paneItems([pane(null)], 0, 4, 100).map(plain);
  expect(unnamed).toMatch(/em-pi\s+omp/);
  expect(unnamed).not.toContain("em-pi · em-pi");
});
