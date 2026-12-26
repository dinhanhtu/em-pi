import { describe, expect, test } from "bun:test";
import { cardWindow } from "../tui/card-window.ts";
import { visible } from "../tui/term.ts";
import { sessionItems } from "../tui/views.ts";
import type { OpenSession, Pane, SessionRow } from "../web/src/types.ts";

const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const row = (id: string, title: string): SessionRow => ({ id, agent: "omp", project: "p", cwd: "/p", title, updated: Date.now(), size: 1 });
const open = new Map<string, OpenSession>([["a", { id: "a", paneId: "pane-a", agent: "omp", label: "p" }]]);
const pane = {
  paneId: "pane-a",
  agent: "omp",
  busy: true,
  tool: { name: "bash", text: "run the tests" },
  activity: [{ from: Date.now() - 600_000, to: Date.now(), s: "working" }],
  subs: [{ id: "x", name: "reviewer", parent: null, working: true }],
  jobs: [],
} as unknown as Pane;

describe("sessionItems strip", () => {
  test("an open session shows its pane's tool under it, a closed one nothing, and sub-agents are left to the session card", () => {
    const rows = sessionItems([row("a", "alpha"), row("b", "beta")], 1, 20, 100, "", open, [pane]).map(strip);
    const at = rows.findIndex((r) => r.includes("alpha"));
    expect(rows[at + 2]).toContain("bash run the tests");
    expect(rows.some((r) => r.includes("spawned"))).toBe(false);
    expect(rows.findIndex((r) => r.includes("beta"))).toBe(at + 3);
  });
  test("with no pane found the list is one row per session, as before", () => {
    const rows = sessionItems([row("a", "alpha"), row("b", "beta")], 0, 20, 100, "", open, []);
    expect(rows).toHaveLength(2);
    for (const r of rows) expect(visible(r)).toBeLessThanOrEqual(100);
  });
  test("the selected session stays whole in a short window even when the cards above it are tall", () => {
    const rows = sessionItems([row("a", "alpha"), row("b", "beta")], 1, 4, 100, "", open, [pane]).map(strip);
    expect(rows.some((r) => r.includes("beta"))).toBe(true);
  });
});

describe("cardWindow", () => {
  const cards = [["a1", "a2", "a3"], ["b1", "b2"], ["c1", "c2", "c3"]];
  test("starts at the card the plain window chose when it fits", () => {
    expect(cardWindow(cards, 1, 0, 8)).toEqual(cards.flat());
  });
  test("moves on past cards above until the selected one is whole", () => {
    expect(cardWindow(cards, 2, 0, 4)).toEqual(["c1", "c2", "c3"]);
  });
  test("a card taller than the window is cut to it", () => {
    expect(cardWindow(cards, 0, 0, 2)).toEqual(["a1", "a2"]);
  });
});
