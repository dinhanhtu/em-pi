import { describe, expect, test } from "bun:test";
import { gatePanes } from "../web/src/gatePanes.ts";
import { inboxItems } from "../tui/views.ts";
import { gateStrips } from "../tui/activity.ts";
import type { GateItem, KnownRoutine, Pane } from "../web/src/types.ts";

const now = Date.now();
const pane = (id: string, cwd: string, over: Partial<Pane> = {}): Pane =>
  ({ paneId: id, cwd, agent: "omp", busy: false, status: "idle", pinnedAt: null, lastChange: 0, activity: [{ from: now - 300_000, to: now, s: "working" }], subs: [], jobs: [], ...over }) as unknown as Pane;
const strip = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

describe("gatePanes", () => {
  test("keeps agents inside the folder, not a sibling that shares its name prefix, and not panes with nothing to show", () => {
    const panes = [pane("a", "/w/shop"), pane("b", "/w/shop/api"), pane("c", "/w/shop-old"), pane("d", "/w/shop", { activity: [] }), pane("e", "/w/shop", { agent: null })];
    expect(gatePanes(panes, "/w/shop").shown.map((p) => p.paneId).sort()).toEqual(["a", "b"]);
  });
  test("cuts to two, the ones waiting on you first, and counts the rest", () => {
    const panes = [pane("a", "/w/s"), pane("b", "/w/s"), pane("c", "/w/s", { status: "attention" })];
    const r = gatePanes(panes, "/w/s");
    expect(r.shown[0]!.paneId).toBe("c");
    expect(r.shown).toHaveLength(2);
    expect(r.more).toBe(1);
  });
  test("a routine with no folder, or one under ~, matches none", () => {
    expect(gatePanes([pane("a", "/w/s")], null).shown).toEqual([]);
    expect(gatePanes([pane("a", "/w/s")], "~").shown).toEqual([]);
  });
});

describe("inbox strips in the text client", () => {
  const gate = (id: string, routine: string) => ({ id, routine, title: `ask ${id}`, created: new Date().toISOString(), expires: null }) as unknown as GateItem;
  const known = [{ name: "deploy", project: "/w/shop" }] as unknown as KnownRoutine[];
  test("a gate lists the agents in its routine's project under it, the next gate follows", () => {
    const panes = [pane("a", "/w/shop", { name: "shop" } as Partial<Pane>)];
    const gates = [gate("1", "deploy"), gate("2", "other")];
    const rows = inboxItems(gates, [], 1, 20, 100, () => "", (g, on) => gateStrips(g, known, panes, on, 100)).map(strip);
    const at = rows.findIndex((r) => r.includes("ask 1"));
    expect(rows[at + 1]).toContain("@shop");
    expect(rows.findIndex((r) => r.includes("ask 2"))).toBeGreaterThan(at + 2);
  });
  test("a gate with no agent in its project is one row, as before", () => {
    const rows = inboxItems([gate("1", "other"), gate("2", "other")], [], 0, 20, 100, () => "", (g, on) => gateStrips(g, known, [pane("a", "/w/shop")], on, 100));
    expect(rows).toHaveLength(2);
  });
});
