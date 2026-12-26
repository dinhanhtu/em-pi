import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { scopeKey, scopeLines, startScope } from "../tui/plan-scope.ts";
import { renderApp } from "../tui/render.ts";
import type { MonPane, PlanData } from "../web/src/monitorLogic.ts";

const pane = (paneId: string, name: string): MonPane => ({ paneId, name, folder: "em-pi", agent: "omp", status: "idle", forMs: 0, model: null, contextPercent: null, branch: null, changed: 0, ahead: 0, lastPrompt: null });
const panes = [pane("p1", "api"), pane("p2", "web"), pane("p3", "docs")];
const plain = (rows: string[]) => rows.join("\n").replace(/\x1b\[[0-9;]*m/g, "");

const data = (paneIds: string[] | null): PlanData => ({
  settings: { enabled: true, time: "17:30", tz: "UTC", notify: true, model: "", paneIds },
  plan: null,
  status: { state: "idle" },
  auto: { state: "off", at: 0, stage: 0, message: "" },
});

describe("The panes the Monitor's plan is for, in the text client", () => {
  test("unticking a pane saves the rest, ticking the last missing one saves null, and the last tick stays", () => {
    const s = startScope(panes, null);
    s.sel = 1;
    expect(scopeKey(s, " ")).toEqual({ save: ["p1", "p3"] });
    s.chosen = ["p1", "p3"];
    expect(scopeKey(s, "enter")).toEqual({ save: null });
    const one = startScope(panes, ["p2"]);
    one.sel = 1;
    expect(scopeKey(one, " ")).toEqual({ bad: "Keep at least one pane ticked." });
    expect(scopeKey(one, "a")).toEqual({ save: null });
  });

  test("a saved choice whose panes are all gone shows every pane ticked, as the server plans for", () => {
    const text = plain(scopeLines(startScope(panes, ["gone"]), 10, 80));
    expect(text.match(/\[x\]/g)?.length).toBe(3);
    expect(text).toContain("every pane");
  });

  const make = (paneIds: string[] | null, open = panes) => {
    const posts: [string, unknown][] = [];
    const api = new Api("http://x", null);
    api.get = (async (path: string) => (path === "/api/monitor/plan" ? { ok: true, ...data(paneIds) } : { ok: true, gates: [], runs: [], sessions: [], panes: open, issues: [], projects: [], failedBoards: [], openTasks: 0 })) as typeof api.get;
    api.post = (async (path: string, body?: unknown) => {
      posts.push([path, body]);
      return { ok: true };
    }) as typeof api.post;
    return { app: new App(api, () => ({ w: 100, h: 24 }), () => {}), posts };
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };

  test("p lists the open panes with the saved choice, a tick is sent at once and Esc goes back to the plan", async () => {
    const { app, posts } = make(["p1", "p2"]);
    await press(app, "5", "P", "p");
    expect(plain(renderApp(app))).toContain("Plan for these panes");
    expect(plain(renderApp(app))).toContain("[ ] docs");
    await press(app, "j", "j", " ");
    expect(posts).toEqual([["/api/monitor/panes", { paneIds: null }]]);
    await press(app, "esc");
    expect(plain(renderApp(app))).toContain("Written each day");
  });

  test("with a single pane open it says the plan is for it and shows no choice", async () => {
    const { app, posts } = make(null, [pane("p1", "api")]);
    await press(app, "5", "P", "p");
    expect(plain(renderApp(app))).toContain("Only one pane is open");
    expect(plain(renderApp(app))).not.toContain("[x]");
    expect(posts).toEqual([]);
  });
});
