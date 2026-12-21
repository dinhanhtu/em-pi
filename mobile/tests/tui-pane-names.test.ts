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

test("the line under a pane wraps over two rows, ends in an ellipsis past that, and the selected pane stays whole in a short list", () => {
  const said = "Run the whole mobile test suite and fix whatever fails today";
  const mk = (id: string, text: string) => ({ ...pane(null), paneId: id, lastPrompt: text }) as Pane;
  const rows = paneItems([mk("a", said)], 0, 10, 40).map(plain);
  expect(rows).toHaveLength(3);
  expect(rows.slice(1).join(" ").replace(/[│\s]+/g, " ")).toContain(said);
  const longer = paneItems([mk("a", said.repeat(3))], 1, 10, 40).map(plain);
  expect(longer[2]).toContain("…");
  const many = [mk("a", said), mk("b", said), mk("c", said), mk("d", said)];
  for (let sel = 0; sel < many.length; sel++) {
    const shown = paneItems(many, sel, 7, 40).map(plain);
    expect(shown.length).toBeLessThanOrEqual(7);
    expect(shown.filter((r) => r.includes("em-pi ")).length).toBeGreaterThan(0);
  }
  expect(paneItems(many, 3, 7, 40).map(plain).join("\n")).toMatch(/em-pi/);
});

test("an unnamed pane lists its session title under its project, a named one does not", () => {
  const titled = { ...pane(null), sessionTitle: "CMPT: Update em-autocompact extension" } as Pane;
  expect(paneItems([titled], 0, 10, 80).map(plain).join("\n")).toContain("CMPT: Update em-autocompact extension");
  expect(paneItems([{ ...titled, name: "mine" } as Pane], 0, 10, 80).map(plain).join("\n")).not.toContain("CMPT");
});
