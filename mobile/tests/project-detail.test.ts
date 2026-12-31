import { describe, expect, test } from "bun:test";
import { projectDetail, SESSIONS_SHOWN, type DetailDeps } from "../project-detail.ts";
import { commitLine } from "../web/src/logic.ts";

const session = (id: string, cwd: string, updated: number, extra: Record<string, unknown> = {}) => ({ id, cwd, updated, title: id, agent: "omp" as const, ...extra });
const pane = (paneId: string, cwd: string) => ({ paneId, cwd, name: null, windowName: "win", command: "zsh", agent: null, status: "idle" });
const deps = (over: Partial<DetailDeps>): DetailDeps => ({ git: async () => null, panes: async () => [], sessions: async () => [], ...over });

describe("a project's detail", () => {
  test("only its own folder counts: a sibling that shares a name prefix is not inside it", async () => {
    const d = await projectDetail("/r", "app", deps({
      panes: async () => [pane("%1", "/r/app"), pane("%2", "/r/app/src"), pane("%3", "/r/app-old"), pane("%4", "/r/other")],
      sessions: async () => [session("a", "/r/app/x", 3), session("b", "/r/app-old", 9)],
    }));
    expect(d.panes.map((p) => p.paneId)).toEqual(["%1", "%2"]);
    expect(d.sessions.map((s) => s.id)).toEqual(["a"]);
  });

  test("the newest sessions come first, sub-agents are left out and the list is capped", async () => {
    const many = Array.from({ length: SESSIONS_SHOWN + 3 }, (_, i) => session(`s${i}`, "/r/app", i));
    const d = await projectDetail("/r", "app", deps({ sessions: async () => [...many, session("sub", "/r/app", 999, { parent: "s0" })] }));
    expect(d.sessions).toHaveLength(SESSIONS_SHOWN);
    expect(d.sessions[0]!.id).toBe(`s${SESSIONS_SHOWN + 2}`);
    expect(d.sessions.some((s) => s.id === "sub")).toBe(false);
  });

  test("one unreadable part leaves the others", async () => {
    const d = await projectDetail("/r", "app", deps({ git: async () => { throw new Error("boom"); }, panes: async () => { throw new Error("no tmux"); }, sessions: async () => [session("a", "/r/app", 1)] }));
    expect(d.git).toBeNull();
    expect(d.panes).toEqual([]);
    expect(d.sessions).toHaveLength(1);
  });
});

describe("the last-commit line", () => {
  test("says when, and still shows a commit whose time git did not give", () => {
    const now = 10 * 3600_000;
    expect(commitLine({ subject: "fix it", at: now - 2 * 3600_000 }, now)).toBe("2h ago: fix it");
    expect(commitLine({ subject: "fix it", at: null }, now)).toBe("fix it");
    expect(commitLine({ subject: null, at: now }, now)).toBeNull();
    expect(commitLine(null)).toBeNull();
  });
});
