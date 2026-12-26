import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { linePaneKey, linePaneLines, startLinePane } from "../tui/plan-pane.ts";
import { planKey, startPlan } from "../tui/monitor-plan.ts";
import { renderApp } from "../tui/render.ts";
import type { MonPane, PlanData } from "../web/src/monitorLogic.ts";

const pane = (paneId: string, name: string, status: MonPane["status"] = "idle"): MonPane => ({ paneId, name, folder: "em-pi", agent: "omp", status, forMs: 0, model: null, contextPercent: null, branch: null, changed: 0, ahead: 0, lastPrompt: null });
const panes = [pane("p1", "api"), pane("p2", "web"), pane("p3", "docs", "attention")];
const plain = (rows: string[]) => rows.join("\n").replace(/\x1b\[[0-9;]*m/g, "");

const data = (): PlanData => ({
  settings: { enabled: true, time: "17:30", tz: "UTC", notify: true, model: "", paneIds: null },
  plan: {
    for: "2026-12-27",
    madeAt: Date.now(),
    summary: "",
    lines: [
      { task: "Add the route", taskId: null, project: "em-pi", minutes: 30, paneId: "p1", pane: "api", stage: 1, why: "" },
      { task: "Build the screen", taskId: null, project: "em-pi", minutes: 30, paneId: null, pane: null, stage: 1, why: "" },
    ],
  },
  status: { state: "idle" },
  auto: { state: "off", at: 0, stage: 0, message: "" },
});

describe("The pane of a line of the Monitor's plan, in the text client", () => {
  test("a line's number then @ names that line, and @ alone or past the plan is refused with the reason", () => {
    const s = startPlan(data());
    s.pick = "2";
    expect(planKey(s, "@")).toEqual({ pane: 1 });
    expect(planKey(s, "@")).toMatchObject({ bad: expect.stringContaining("number") });
    s.pick = "9";
    expect(planKey(s, "@")).toEqual({ bad: "The plan has no line 9." });
  });

  test("the list opens on the line's own pane, picking it again changes nothing, and a pane waiting on you is refused", () => {
    const s = startLinePane(0, "Add the route", panes, "p1");
    expect(s.sel).toBe(1);
    expect(linePaneKey(s, "enter")).toEqual({ bad: "Line 1 goes to api already." });
    linePaneKey(s, "j");
    expect(linePaneKey(s, "enter")).toEqual({ set: "p2" });
    linePaneKey(s, "j");
    expect(linePaneKey(s, "enter")).toEqual({ bad: "docs is waiting for you: answer it first." });
    linePaneKey(s, "k");
    linePaneKey(s, "k");
    linePaneKey(s, "k");
    expect(linePaneKey(s, "enter")).toEqual({ set: null });
    expect(plain(linePaneLines(s, 10, 80))).toContain("docs (waiting) em-pi");
  });

  const make = (refuse = false) => {
    const posts: [string, unknown][] = [];
    const api = new Api("http://x", null);
    api.get = (async (path: string) => (path === "/api/monitor/plan" ? { ok: true, ...data() } : { ok: true, gates: [], runs: [], sessions: [], panes, issues: [], projects: [], failedBoards: [], openTasks: 0 })) as typeof api.get;
    api.post = (async (path: string, body?: unknown) => {
      posts.push([path, body]);
      if (refuse) throw new Error("That pane is not open any more.");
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

  test("2@ lists the open panes, Enter sends the line there at once and the plan shows again", async () => {
    const { app, posts } = make();
    await press(app, "5", "P", "2", "@");
    expect(plain(renderApp(app))).toContain("Pane for line 2");
    await press(app, "j", "j", "enter");
    expect(posts).toEqual([["/api/monitor/plan/line", { index: 1, paneId: "p2" }]]);
    expect(plain(renderApp(app))).toContain("Written each day");
  });

  test("a refusal from the server keeps the list open so another pane can be picked", async () => {
    const { app, posts } = make(true);
    await press(app, "5", "P", "2", "@", "j", "enter");
    expect(posts.length).toBe(1);
    expect(plain(renderApp(app))).toContain("Pane for line 2");
  });
});
