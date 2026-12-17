import { describe, expect, test } from "bun:test";
import type { OmpTarget } from "../detect.ts";
import { findOpenSessions, forgetOpenSessions, openSessions, type Deps, type OpenSession } from "../open-sessions.ts";
import type { PaneInfo } from "../tmux.ts";

const pane = (paneId: string, command: string, cwd: string): PaneInfo => ({ paneId, pid: 1, session: "0", window: 1, windowName: "w", index: 1, target: `0:1.${paneId.slice(1)}`, command, cwd, focused: false, isOmp: false, server: "s", cursor: { x: 0, y: 0 } });
const target = { kind: "direct" } as unknown as OmpTarget;

function deps(panes: PaneInfo[], over: Partial<Deps> = {}): Deps {
  return {
    panes: async () => panes,
    ompTargets: async () => new Map(panes.filter((p) => p.command === "omp").map((p) => [p.paneId, target])),
    ompSession: async (p) => ({ id: `omp-of-${p.paneId}` }),
    agentCwd: async (p) => p.cwd,
    claude: () => [{ id: "c-new", cwd: "/w/a" }, { id: "c-old", cwd: "/w/a" }, { id: "c-b", cwd: "/w/b" }] as never,
    agy: () => [{ id: "g1", cwd: "/w/g" }] as never,
    ...over,
  };
}

describe("findOpenSessions", () => {
  test("an omp pane gives its own session; Claude and agy give the newest session in their folder; shells give nothing", async () => {
    const rows = await findOpenSessions(deps([pane("%1", "omp", "/w/a"), pane("%2", "claude", "/w/a"), pane("%3", "agy", "/w/g"), pane("%4", "bash", "/w/a"), pane("%5", "nvim", "/w/a")]));
    expect(rows.map((r) => [r.paneId, r.agent, r.id])).toEqual([["%1", "omp", "omp-of-%1"], ["%2", "claude", "c-new"], ["%3", "agy", "g1"]]);
  });
  test("an agent in a folder with no session, and an omp whose session is unknown, are left out", async () => {
    const rows = await findOpenSessions(deps([pane("%1", "claude", "/w/none"), pane("%2", "omp", "/w/a")], { ompSession: async () => null }));
    expect(rows).toEqual([]);
  });
  test("the session lists are only read when a pane needs them", async () => {
    let reads = 0;
    await findOpenSessions(deps([pane("%1", "omp", "/w/a"), pane("%2", "bash", "/w")], { claude: () => (reads++, []), agy: () => (reads++, []) }));
    expect(reads).toBe(0);
    await findOpenSessions(deps([pane("%1", "claude", "/w/a"), pane("%2", "claude", "/w/b")], { claude: () => (reads++, []) }));
    expect(reads).toBe(1);
  });
});

describe("openSessions cache", () => {
  const row = (id: string): OpenSession => ({ id, paneId: "%1", agent: "omp", label: "0:1.1" });

  test("answers from one read inside the window, and looks again once a pane was opened", async () => {
    forgetOpenSessions();
    let reads = 0;
    const find = async () => [row(`s${++reads}`)];
    expect((await openSessions(1000, find))[0]!.id).toBe("s1");
    expect((await openSessions(2000, find))[0]!.id).toBe("s1");
    forgetOpenSessions();
    expect((await openSessions(2100, find))[0]!.id).toBe("s2");
  });
});
