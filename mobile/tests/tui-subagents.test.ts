import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { startSubAgents, subAgentKey, subAgentLines } from "../tui/subagents.ts";
import type { SessionRow } from "../web/src/types.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const row = (id: string, updated: number, children?: SessionRow[]): SessionRow => ({ id, agent: "omp", project: "p", cwd: "/p", title: id, agentName: `agent-${id}`, updated, size: 1, children });

describe("the sub-agent list", () => {
  test("it nests, newest first, and keeps agents older than the phone's recent window", () => {
    const p = startSubAgents([row("a", 1), row("b", Date.now(), [row("c", Date.now())])]);
    expect(p.rows.map((r) => [r.row.id, r.depth])).toEqual([["b", 0], ["c", 1], ["a", 0]]);
    expect(subAgentLines(p).map(plain)[1]).toBe("    agent-c");
  });

  test("Enter returns the chosen row, ↓ moves, Esc backs out", () => {
    const p = startSubAgents([row("a", 2), row("b", 1)]);
    expect(subAgentKey(p, "down")).toBeNull();
    expect((subAgentKey(p, "enter") as SessionRow).id).toBe("b");
    expect(subAgentKey(p, "esc")).toBe("back");
  });
});

describe("s in a transcript", () => {
  const make = (children: SessionRow[]) => {
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      if (path.startsWith("/api/sessions/rx-1")) return { ok: true, entries: [], cursor: null, children };
      if (path.startsWith("/api/sessions/b")) return { ok: true, entries: [{ id: "e", ts: "", kind: "user", text: "hello from b" }], cursor: null };
      return ({ "/api/panes": [], "/api/gates": { gates: [] }, "/api/routines": { runs: [] } } as Record<string, unknown>)[path] ?? { ok: true, sessions: [] };
    }) as typeof api.get;
    const app = new App(api, () => ({ w: 90, h: 24 }), () => {});
    app.mode = { k: "read", id: "rx-1", title: "T", entries: [], cursor: null, from: 0 };
    return app;
  };
  const screen = (app: App) => renderApp(app).map(plain).join("\n");

  test("it lists the sub-agents, Enter reads one, then q comes back to the list and Esc to the transcript", async () => {
    const app = make([row("b", 5)]);
    app.key("s");
    await Bun.sleep(20);
    expect(screen(app)).toContain("agent-b");
    app.key("enter");
    await Bun.sleep(20);
    expect(screen(app)).toContain("hello from b");
    app.key("q");
    await Bun.sleep(20);
    expect(app.mode.k).toBe("subagents");
    app.key("esc");
    await Bun.sleep(20);
    expect(app.mode.k).toBe("read");
  });

  test("a session with none says so and stays on the transcript", async () => {
    const app = make([]);
    app.key("s");
    await Bun.sleep(20);
    expect(app.mode.k).toBe("read");
    expect(app.toast?.text).toBe("This session spawned no sub-agents.");
  });
});
