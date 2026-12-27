import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { planKey, planLines, startPlan } from "../tui/monitor-plan.ts";
import { renderApp } from "../tui/render.ts";
import type { PlanData } from "../web/src/monitorLogic.ts";

const line = (task: string, stage: number, over: Record<string, unknown> = {}) => ({ task, taskId: null, project: "em-pi", minutes: 30, paneId: "p1", pane: "web", stage, why: "", ...over });

const plan = (over: Partial<PlanData> = {}): PlanData => ({
  settings: { enabled: true, time: "17:30", tz: "UTC", notify: true, model: "", paneIds: null },
  plan: { for: "2026-12-27", madeAt: Date.now() - 3_600_000, summary: "API first, then the web.", lines: [line("Add the route", 1), line("Skip me", 1, { skip: true }), line("Build the screen", 2, { why: "needs the route" })] },
  status: { state: "idle" },
  auto: { state: "off", at: 0, stage: 0, message: "" },
  ...over,
});

const plain = (rows: string[]) => rows.join("\n").replace(/\x1b\[[0-9;]*m/g, "");

describe("The Monitor's plan in the text client", () => {
  test("the plan reads by stage, with a skipped line marked and the first stage's tasks counted without it", () => {
    const text = plain(planLines(startPlan(plan()), 80));
    expect(text).toContain("Stage 1 1 task · 30 min");
    expect(text).toContain("Stage 2 1 task");
    expect(text).toContain("Skip me");
    expect(text).toContain("skipped");
    expect(text).toContain("needs the route");
    expect(text.indexOf("Add the route")).toBeLessThan(text.indexOf("Build the screen"));
  });

  test("without a plan it says when one is written, and a failed or running write shows above that", () => {
    const text = plain(planLines(startPlan(plan({ plan: null, status: { state: "failed", error: "model down" } })), 80));
    expect(text).toContain("The last plan failed: model down");
    expect(text).toContain("written each day at 17:30");
  });

  test("a stepped scroll starts from the line shown, not from an end that was asked for", () => {
    const s = startPlan(plan());
    s.from = Number.MAX_SAFE_INTEGER;
    s.at = 7;
    planKey(s, "up");
    expect(s.from).toBe(6);
  });

  test("a stops an automatic run that is going and starts one otherwise", () => {
    const s = startPlan(plan());
    expect(planKey(s, "a")).toBe("start");
    s.data = plan({ auto: { state: "running", at: 0, stage: 2, message: "waiting on web" } });
    expect(planKey(s, "a")).toBe("stop");
    expect(plain(planLines(s, 80))).toContain("Automatic run running · stage 2 · waiting on web");
  });

  const make = (data: PlanData, refuse = "") => {
    const posts: [string, unknown][] = [];
    const api = new Api("http://x", null);
    api.get = (async (path: string) => (path === "/api/monitor/plan" ? { ok: true, ...data } : { ok: true, gates: [], runs: [], sessions: [], panes: [], issues: [], projects: [], failedBoards: [], openTasks: 0 })) as typeof api.get;
    api.post = (async (path: string, body?: unknown) => {
      posts.push([path, body]);
      if (refuse) throw new Error(refuse);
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

  test("P on the Monitor tab opens the plan, n writes one and a starts the automatic run", async () => {
    const { app, posts } = make(plan());
    await press(app, "5", "P");
    expect(plain(renderApp(app))).toContain("Plan for");
    await press(app, "n", "a");
    expect(posts).toEqual([["/api/monitor/plan", undefined], ["/api/monitor/auto", { action: "start" }]]);
  });

  test("a refusal from the server is shown as it is worded and q goes back to the Monitor", async () => {
    const { app } = make(plan(), "A plan is being written: wait for it.");
    await press(app, "5", "P", "a");
    expect(plain(renderApp(app))).toContain("A plan is being written: wait for it.");
    await press(app, "q");
    expect(plain(renderApp(app))).not.toContain("Stage 1");
  });

  test("a line's number then s, > or < skips it, brings it back or moves its stage, as the phone's line editor does", async () => {
    const { app, posts } = make(plan());
    await press(app, "5", "P", "1", "s", "2", "s", "3", "<", "1", ">");
    expect(posts).toEqual([
      ["/api/monitor/plan/line", { index: 0, skip: true }],
      ["/api/monitor/plan/line", { index: 1, skip: false }],
      ["/api/monitor/plan/line", { index: 2, stage: 1 }],
      ["/api/monitor/plan/line", { index: 0, stage: 2 }],
    ]);
  });

  test("an edit without a line number, for a line that is not there or below the first stage says so and sends nothing", async () => {
    const { app, posts } = make(plan());
    await press(app, "5", "P", "s");
    expect(plain(renderApp(app))).toContain("Type a line's number first");
    await press(app, "9", "s");
    expect(plain(renderApp(app))).toContain("The plan has no line 9.");
    await press(app, "1", "<");
    expect(plain(renderApp(app))).toContain("Line 1 is in the first stage already.");
    expect(posts).toEqual([]);
  });

  test("Esc drops the digits typed before it goes back, and the lines carry their numbers", async () => {
    const { app } = make(plan());
    await press(app, "5", "P", "2");
    expect(plain(renderApp(app))).toContain("line 2:");
    await press(app, "esc");
    expect(plain(renderApp(app))).toContain("Plan for");
    expect(plain(renderApp(app))).toMatch(/\b3 +• Build the screen/);
  });

  test("d and o switch the daily plan and its notice, sending the settings the server takes together", async () => {
    const { app, posts } = make(plan());
    await press(app, "5", "P");
    expect(plain(renderApp(app))).toContain("Written each day on at 17:30  Notifies on");
    await press(app, "d", "o");
    expect(posts).toEqual([
      ["/api/monitor/settings", { enabled: false, time: "17:30", tz: "UTC", notify: true, model: "" }],
      ["/api/monitor/settings", { enabled: true, time: "17:30", tz: "UTC", notify: false, model: "" }],
    ]);
  });

  test("t types a new time, a wrong one is refused and kept for correcting, and m sets the model", async () => {
    const { app, posts } = make(plan());
    await press(app, "5", "P", "t", "backspace", "backspace", "backspace", "backspace", "backspace", "9", "9", ":", "0", "0", "enter");
    expect(plain(renderApp(app))).toContain("The time is HH:MM");
    expect(posts).toEqual([]);
    await press(app, "backspace", "backspace", "backspace", "backspace", "backspace", "0", "8", ":", "1", "5", "enter");
    await press(app, "m", "o", "p", "u", "s", "enter");
    expect(posts.map(([, b]) => b)).toEqual([
      { enabled: true, time: "08:15", tz: "UTC", notify: true, model: "" },
      { enabled: true, time: "17:30", tz: "UTC", notify: true, model: "opus" },
    ]);
  });

  test("c types what to change, spaces and all, and Enter asks the model about the plan", async () => {
    const { app, posts } = make(plan());
    await press(app, "5", "P", "c", "r", "u", "n", " ", "a", "p", "i", " ", "f", "i", "r", "s", "t");
    expect(plain(renderApp(app))).toContain("What to change in the plan");
    expect(plain(renderApp(app))).toContain("run api first");
    await press(app, "enter");
    expect(posts).toEqual([["/api/monitor/plan/discuss", { message: "run api first" }]]);
    expect(plain(renderApp(app))).toContain("Asked.");
    expect(plain(renderApp(app))).not.toContain("What to change in the plan");
  });

  test("c without a plan, or an empty message, says so and sends nothing", async () => {
    const none = make(plan({ plan: null }));
    await press(none.app, "5", "P", "c");
    expect(plain(renderApp(none.app))).toContain("Write a plan first, then talk about it.");
    const { app, posts } = make(plan());
    await press(app, "5", "P", "c", " ", "enter");
    expect(plain(renderApp(app))).toContain("Write what you want changed");
    expect(plain(renderApp(app))).toContain("What to change in the plan");
    expect(posts).toEqual([]);
  });

  test("a message the server drops because a plan is being written stays typed, as after a refusal", async () => {
    const { app, posts } = make(plan());
    app["api"].post = (async (path: string, body?: unknown) => {
      posts.push([path, body]);
      return { ok: true, started: false };
    }) as never;
    await press(app, "5", "P", "c", "h", "i", "enter");
    expect(plain(renderApp(app))).toContain("A plan is being written: send it again");
    expect(plain(renderApp(app))).toContain("What to change in the plan");
    expect(plain(renderApp(app))).toContain("hi");
  });

  test("a message stops growing at the length the server takes", () => {
    const s = startPlan(plan());
    planKey(s, "c");
    for (let i = 0; i < 1005; i++) planKey(s, "x");
    expect(s.typed?.text.length).toBe(1000);
  });

  test("Tab in the plan's model box finishes the name from omp's and agy's models, and lists the choices when there are several", async () => {
    const { app, posts } = make(plan());
    const get = app["api"].get.bind(app["api"]);
    app["api"].get = (async (path: string) =>
      path === "/api/routines/models" ? { ok: true, models: ["alibaba-token-plan/qwen4-max", "anthropic/claude-sonnet-5-5", "anthropic/claude-opus-5"] }
      : path === "/api/routines/agy-models" ? { ok: true, models: ["agy/gemini-3-pro"] }
      : get(path)) as never;
    await press(app, "5", "P", "m");
    await press(app, "q", "w", "tab");
    expect(plain(renderApp(app))).toContain("alibaba-token-plan/qwen4-max");
    await press(app, "enter");
    expect(posts.at(-1)?.[1]).toMatchObject({ model: "alibaba-token-plan/qwen4-max" });
    await press(app, "m", "a", "n", "t", "tab");
    expect(plain(renderApp(app))).toContain("2 match");
    expect(plain(renderApp(app))).toContain("anthropic/claude-");
    await press(app, "esc", "m", "g", "e", "m", "tab");
    expect(plain(renderApp(app))).toContain("agy/gemini-3-pro");
  });

  test("Tab in the time box does nothing", () => {
    const s = startPlan(plan());
    planKey(s, "t");
    planKey(s, "tab");
    expect(s.typed).toMatchObject({ field: "time", text: "17:30" });
  });

  test("Esc drops what was typed without sending it", async () => {
    const { app, posts } = make(plan());
    await press(app, "5", "P", "m", "x", "esc");
    expect(plain(renderApp(app))).not.toContain("Model (empty");
    expect(posts).toEqual([]);
  });
});
