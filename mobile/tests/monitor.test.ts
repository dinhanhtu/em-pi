import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildIssues, monPanes, projectOf, type Monitor, type MonPane, type OpenTask, type SnapRow } from "../monitor.ts";
import { assignPanes, carrySkips, parsePlan, parsePlanSettings, PlanService, planDay, planTasks, scopeMonitor, type PlanLine } from "../monitor-plan.ts";
import type { PushPayload } from "../push.ts";

const pane = (over: Partial<MonPane>): MonPane => ({ paneId: "%1", name: "api", folder: "api", agent: "omp", status: "idle", forMs: 5 * 60_000, model: null, contextPercent: null, branch: "main", changed: 0, ahead: 0, lastPrompt: null, ...over });
const task = (over: Partial<OpenTask>): OpenTask => ({ task_id: "t1", feature_slug: "f", description: "Do it", status: "todo", phase: "build", project: "api", ...over }) as OpenTask;

describe("buildIssues", () => {
  test("a waiting pane and a failed task are high, and come before the medium ones", () => {
    const issues = buildIssues([pane({ ahead: 2 }), pane({ paneId: "%2", name: "web", status: "attention" })], [task({ status: "failed" })], []);
    expect(issues.map((i) => i.kind)).toEqual(["waiting", "task", "unpushed"]);
    expect(issues[0]!.level).toBe("high");
  });

  test("many failed tasks of one project make one issue, not one each", () => {
    const failed = ["a", "b", "c"].map((id) => task({ task_id: id, status: "failed", description: "" }));
    const out = buildIssues([], [...failed, task({ task_id: "z", status: "failed", project: "web" })], []);
    expect(out.map((i) => i.text)).toEqual(["api: 3 tasks failed, e.g. f", "web: task failed, Do it"]);
  });

  test("unpushed commits on a working pane are not an issue yet, and a short run is not long", () => {
    expect(buildIssues([pane({ status: "working", ahead: 3, forMs: 10 * 60_000 })], [], [])).toEqual([]);
  });

  test("a run over an hour and a nearly full context are medium", () => {
    const kinds = buildIssues([pane({ status: "working", forMs: 61 * 60_000, contextPercent: 90 })], [], []).map((i) => i.kind);
    expect(kinds.sort()).toEqual(["context", "long"]);
  });

  test("a quota window under 20% is medium, under 10% high; a healthy one is silent", () => {
    const w = (key: string, remaining: number) => ({ key, label: key, remaining, resetsAt: null });
    const out = buildIssues([], [], [{ id: "claude", label: "Claude", windows: [w("5h", 15), w("7d", 5), w("month", 80)] }] as never);
    expect(out.map((i) => [i.level, i.text])).toEqual([["high", "Claude 7d: 5% left"], ["med", "Claude 5h: 15% left"]]);
  });
});

describe("monPanes", () => {
  const row = (over: Partial<SnapRow>): SnapRow => ({ paneId: "%1", name: "", cwd: "/home/t/Develop/api", target: "s:1.0", agent: "omp", status: "working", lastChange: 900, runStart: 400, lastPrompt: null, context: { tokens: 50, window: 200 }, git: null, ...over });
  test("a pane deep in a project counts for the project, and a path outside the root for its folder", () => {
    expect(projectOf("/home/t/Develop/em/rust-core/src", "/home/t/Develop/")).toBe("em");
    expect(projectOf("/srv/other/app", "/home/t/Develop")).toBe("app");
  });

  test("an unnamed pane carries its session title, a named one does not", () => {
    const [bare, named] = monPanes([row({ sessionTitle: "PKF86: Review the SRS" }), row({ paneId: "%2", name: "mine", sessionTitle: "PKF86: Review the SRS" })], 1000);
    expect([bare!.title, named!.title]).toEqual(["PKF86: Review the SRS", null]);
  });

  test("keeps agent panes only, names them by folder, and measures a working pane from its run start", () => {
    const [p, ...rest] = monPanes([row({}), row({ paneId: "%2", agent: null })], 1000);
    expect(rest).toEqual([]);
    expect([p!.name, p!.folder, p!.forMs, p!.contextPercent]).toEqual(["api", "api", 600, 25]);
  });
});

describe("parsePlan", () => {
  const panes = [pane({ paneId: "%1", name: "api" }), pane({ paneId: "%2", name: "web", folder: "web", status: "attention" })];
  const open = [task({ task_id: "A", description: "Fix login" })];
  const text = (lines: unknown[]) => `Here: ${JSON.stringify({ summary: "s", lines })} done`;

  test("maps a known task id to its board title, rounds minutes, and keeps a follow-up that is not on a board", () => {
    const p = parsePlan(text([{ task: "A", project: "x", minutes: 47, why: "w" }, { task: "Push commits", project: "api", minutes: 3, why: "" }]), panes, open, "2026-12-12", 1)!;
    expect(p.lines.map((l) => [l.task, l.taskId, l.project, l.minutes, l.paneId])).toEqual([
      ["Fix login", "A", "api", 45, "%1"],
      ["Push commits", null, "api", 5, "%1"],
    ]);
  });

  test("a pane the model names is ignored: the line goes to its own project's pane", () => {
    const p = parsePlan(text([{ task: "A", minutes: 30, pane: 2 }, { task: "Tidy", project: "web", minutes: 30, pane: 1 }]), panes, open, "d", 1)!;
    expect(p.lines.map((l) => l.paneId)).toEqual(["%1", null]);
  });

  test("text with no usable line is rejected", () => {
    expect(parsePlan("no json", panes, open, "d", 1)).toBeNull();
    expect(parsePlan(text([{ minutes: 5 }]), panes, open, "d", 1)).toBeNull();
  });
});

describe("assignPanes", () => {
  const line = (over: Partial<PlanLine>): PlanLine => ({ task: "t", taskId: null, project: "api", minutes: 60, paneId: null, pane: null, stage: 1, why: "", ...over });
  const two = [pane({ paneId: "%1", name: "a" }), pane({ paneId: "%2", name: "b" })];

  test("spreads one project's work over its panes, least loaded first", () => {
    expect(assignPanes([line({}), line({}), line({}), line({})], two).map((l) => l.paneId)).toEqual(["%1", "%2", "%1", "%2"]);
  });

  test("keeps a line already on a pane and counts its minutes toward that pane's day", () => {
    const out = assignPanes([line({ minutes: 60, paneId: "%2", pane: "b" }), line({}), line({})], two);
    expect(out.map((l) => l.paneId)).toEqual(["%2", "%1", "%1"]);
  });

  test("skips a pane that waits, is nearly full, or would pass a day's work; says why when none is left", () => {
    const panes = [pane({ paneId: "%1", status: "attention" }), pane({ paneId: "%2", contextPercent: 90 }), pane({ paneId: "%3" })];
    const out = assignPanes([line({ minutes: 300 }), line({ minutes: 200, why: "w" }), line({ project: "web" })], panes);
    expect(out.map((l) => l.paneId)).toEqual(["%3", null, null]);
    expect(out[1]!.why).toBe("No free pane in api; w");
    expect(out[2]!.why).toBe("Open a pane for web");
  });
});

describe("stages and named panes", () => {
  const panes = [pane({ paneId: "%1", name: "a" }), pane({ paneId: "%2", name: "web", folder: "web" }), pane({ paneId: "%3", name: "w", status: "attention" })];
  const text = (lines: object[]) => JSON.stringify({ summary: "s", lines });

  test("a stage is a whole number from 1 to 9; a missing or odd one is 1", () => {
    const p = parsePlan(text([{ task: "a", minutes: 30, stage: 2.4 }, { task: "b", minutes: 30, stage: 40 }, { task: "c", minutes: 30, stage: 0 }, { task: "d", minutes: 30, stage: "x" }, { task: "e", minutes: 30 }]), panes, [], "d", 1)!;
    expect(p.lines.map((l) => l.stage)).toEqual([2, 9, 1, 1, 1]);
  });

  test("a pane named by number is honoured only in a talk, never across a waiting pane", () => {
    const raw = text([{ task: "a", project: "api", minutes: 30, pane: 2 }, { task: "b", project: "api", minutes: 30, pane: 3 }]);
    expect(parsePlan(raw, panes, [], "d", 1)!.lines.map((l) => l.paneId)).toEqual(["%1", "%1"]);
    expect(parsePlan(raw, panes, [], "d", 1, true)!.lines.map((l) => l.paneId)).toEqual(["%2", "%1"]);
  });
});

describe("scopeMonitor", () => {
  const m = (): Monitor => ({
    at: 0,
    panes: [pane({ paneId: "%1", folder: "api" }), pane({ paneId: "%2", name: "web", folder: "web" })],
    projects: [],
    issues: [{ kind: "waiting", level: "high", text: "web waits", paneId: "%2" }, { kind: "task", level: "high", text: "api failed", project: "api" }, { kind: "quota", level: "med", text: "low" }],
    open: [task({ task_id: "a", project: "api" }), task({ task_id: "w", project: "web" })],
    failedBoards: [],
  });

  test("keeps only the chosen panes, their projects' tasks, and the issues that concern them or nobody in particular", () => {
    const s = scopeMonitor(m(), ["%1"]);
    expect(s.panes.map((p) => p.paneId)).toEqual(["%1"]);
    expect(s.open.map((t) => t.task_id)).toEqual(["a"]);
    expect(s.issues.map((i) => i.text)).toEqual(["api failed", "low"]);
  });

  test("no choice, or a choice of panes that are gone, plans for every pane", () => {
    expect(scopeMonitor(m(), null).panes).toHaveLength(2);
    expect(scopeMonitor(m(), ["%9"]).panes).toHaveLength(2);
  });
});

describe("planTasks", () => {
  test("tasks of a project with a pane come first, then unfinished work before to-dos", () => {
    const open = [task({ task_id: "w", project: "web", status: "failed" }), task({ task_id: "a1", status: "todo" }), task({ task_id: "a2", status: "in-progress" })];
    expect(planTasks(open, [pane({})]).map((t) => t.task_id)).toEqual(["a2", "a1", "w"]);
  });
});

describe("planDay", () => {
  const at = Date.UTC(2026, 11, 11, 10, 30); // 17:30 in Bangkok
  test("is tomorrow from midday on and today before it", () => {
    expect(planDay("Asia/Bangkok", at)).toBe("2026-12-12");
    expect(planDay("Asia/Bangkok", Date.UTC(2026, 11, 11, 2, 0))).toBe("2026-12-11");
  });
});

describe("parsePlanSettings", () => {
  const ok = { enabled: true, time: "17:30", tz: "Asia/Bangkok", notify: true, model: "" };
  test("accepts a valid body and refuses a bad time, zone or model", () => {
    expect(parsePlanSettings(ok)).toEqual(ok);
    expect(parsePlanSettings({ ...ok, time: "25:00" })).toBeNull();
    expect(parsePlanSettings({ ...ok, tz: "Mars/Base" })).toBeNull();
    expect(parsePlanSettings({ ...ok, model: "bad model; rm" })).toBeNull();
  });
});

describe("PlanService", () => {
  const snapshot = (): Monitor => ({ at: 0, panes: [pane({})], projects: [], issues: [], open: [task({ task_id: "A" })], failedBoards: [] });
  const make = (answer: string, clock: { now: number }) => {
    const sent: PushPayload[] = [];
    let asked = 0;
    const svc = new PlanService(
      async (p) => (sent.push(p), 1),
      async () => snapshot(),
      async () => (asked++, answer.startsWith("!") ? { ok: false as const, error: answer.slice(1) } : { ok: true as const, out: answer }),
      join(mkdtempSync(join(tmpdir(), "mon-")), "monitor.json"),
      () => clock.now,
      async () => [],
    );
    return { svc, sent, asks: () => asked };
  };
  const good = JSON.stringify({ summary: "s", lines: [{ task: "A", minutes: 60, pane: 1, why: "w" }] });
  const settings = { enabled: true, time: "17:30", tz: "Asia/Bangkok", notify: true, model: "" };

  test("writes one plan a day at its time and notifies once; before the time nothing runs", async () => {
    const clock = { now: Date.UTC(2026, 11, 11, 9, 0) }; // 16:00 in Bangkok
    const { svc, sent, asks } = make(good, clock);
    svc.save(settings);
    expect(await svc.tick()).toBe(false);
    clock.now = Date.UTC(2026, 11, 11, 10, 31);
    expect(await svc.tick()).toBe(true);
    expect(await svc.tick()).toBe(false);
    expect(asks()).toBe(1);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ view: "monitor", kind: "digest" });
    expect(svc.get().plan).toMatchObject({ for: "2026-12-12", lines: [{ taskId: "A", minutes: 60, paneId: "%1" }] });
  });

  test("a failed scheduled plan is not retried that day and says so; a manual one does not push", async () => {
    const clock = { now: Date.UTC(2026, 11, 11, 10, 31) };
    const bad = make("!omp timed out", clock);
    // saving after the time passed starts tomorrow, so save before it
    clock.now = Date.UTC(2026, 11, 11, 9, 0);
    bad.svc.save({ ...settings, time: "17:00" });
    clock.now = Date.UTC(2026, 11, 11, 10, 31);
    await bad.svc.tick();
    await bad.svc.tick();
    expect(bad.asks()).toBe(1);
    expect(bad.sent[0]!.title).toContain("could not");
    expect(bad.svc.get().status).toEqual({ state: "failed", error: "omp timed out" });

    const manual = make(good, clock);
    expect(await manual.svc.generate(false)).toBe(true);
    expect(manual.sent).toEqual([]);
  });

  test("the plan keeps the model that wrote it; a talk that revises the lines names the model then in use", async () => {
    const clock = { now: Date.UTC(2026, 11, 11, 10, 31) };
    const { svc } = make(good, clock);
    svc.save({ ...settings, model: "agy/gemini-4-hydrogen-low" });
    await svc.generate(false);
    expect(svc.get().plan?.model).toBe("agy/gemini-4-hydrogen-low");
    svc.save({ ...settings, model: "" });
    await svc.discuss("same please"); // the fake answers with a whole plan again, so the lines count as revised
    expect(svc.get().plan?.model).toBe("");
  });

  test("a valid answer with no lines says there is nothing to plan, with the model's reason; garbage still says unreadable", async () => {
    const clock = { now: Date.UTC(2026, 11, 11, 10, 31) };
    const none = make(JSON.stringify({ summary: "No open tasks.", lines: [] }), clock);
    await none.svc.generate(false);
    expect(none.svc.get().status).toEqual({ state: "failed", error: expect.stringContaining("Nothing to plan for the chosen panes: No open tasks.") });
    const junk = make("I could not do it", clock);
    await junk.svc.generate(false);
    expect(junk.svc.get().status).toEqual({ state: "failed", error: "The model's plan could not be read: try again." });
  });

  test("the chosen panes survive saving the settings, and the plan is made for them only", async () => {
    const clock = { now: Date.UTC(2026, 11, 11, 9, 0) };
    const sent: string[] = [];
    const svc = new PlanService(
      async () => 1,
      async () => ({ ...snapshot(), panes: [pane({}), pane({ paneId: "%2", name: "web", folder: "web" })], open: [task({ task_id: "A" }), task({ task_id: "W", project: "web" })] }),
      async (text) => (sent.push(text), { ok: true as const, out: good }),
      join(mkdtempSync(join(tmpdir(), "mon-")), "monitor.json"),
      () => clock.now,
      async () => [],
    );
    svc.setPanes(["%2"]);
    svc.save(settings);
    expect(svc.get().settings.paneIds).toEqual(["%2"]);
    await svc.generate(false);
    expect(sent[0]).toContain("project web");
    expect(sent[0]).not.toContain("project api");
  });

  describe("a talk about the plan", () => {
    const two = async () => ({ ...snapshot(), panes: [pane({}), pane({ paneId: "%2", name: "web", folder: "web" })], open: [task({ task_id: "A" }), task({ task_id: "W", project: "web" })] });
    const start = async (answer: string) => {
      const clock = { now: Date.UTC(2026, 11, 11, 9, 0) };
      const prompts: string[] = [];
      let out = good;
      const svc = new PlanService(
        async () => 1,
        two,
        async (text) => (prompts.push(text), out.startsWith("!") ? { ok: false as const, error: out.slice(1) } : { ok: true as const, out }),
        join(mkdtempSync(join(tmpdir(), "mon-")), "monitor.json"),
        () => clock.now,
        async () => [],
      );
      svc.save(settings);
      await svc.generate(false);
      out = answer;
      return { svc, prompts };
    };

    test("a revised list replaces the plan: the stage and the named pane stick, and the talk is kept", async () => {
      const { svc, prompts } = await start(JSON.stringify({ reply: "Moved A to web, second.", lines: [{ task: "A", minutes: 60, stage: 2, pane: 2, why: "w" }] }));
      expect(await svc.discuss("put A on web, after the rest")).toBe(true);
      expect(prompts.at(-1)).toContain("put A on web");
      const p = svc.get().plan!;
      expect(p.lines[0]).toMatchObject({ taskId: "A", stage: 2, paneId: "%2" });
      expect(p.chat).toEqual([{ from: "you", text: "put A on web, after the rest" }, { from: "plan", text: "Moved A to web, second." }]);
      expect(svc.get().status).toEqual({ state: "idle" });
    });

    test("a plain-text answer keeps the plan and is added to the talk", async () => {
      const { svc } = await start("It is a day for the API.");
      const before = svc.get().plan!.lines;
      await svc.discuss("why?");
      expect(svc.get().plan!.lines).toEqual(before);
      expect(svc.get().plan!.chat!.at(-1)).toEqual({ from: "plan", text: "It is a day for the API." });
    });

    test("needs a plan; a failed call says so and keeps the plan", async () => {
      const none = new PlanService(async () => 1, two, async () => ({ ok: true as const, out: good }), join(mkdtempSync(join(tmpdir(), "mon-")), "monitor.json"), () => 0, async () => []);
      expect(await none.discuss("hi")).toBe(false);
      const { svc } = await start("!omp timed out");
      await svc.discuss("hi");
      expect(svc.get().status).toEqual({ state: "failed", error: "omp timed out" });
      expect(svc.get().plan!.chat).toBeUndefined();
    });

    test("a line edit sets stage and pane, and refuses a missing pane or line", async () => {
      const { svc } = await start(good);
      expect(await svc.editLine(0, { stage: 3, paneId: "%2" })).toBeNull();
      expect(svc.get().plan!.lines[0]).toMatchObject({ stage: 3, paneId: "%2", pane: "web" });
      expect(await svc.editLine(0, { paneId: "%9" })).toContain("not open");
      expect(await svc.editLine(5, { stage: 2 })).toContain("no longer");
      expect(await svc.editLine(0, { paneId: null })).toBeNull();
      expect(svc.get().plan!.lines[0]).toMatchObject({ paneId: null, pane: null });
    });

    test("the talk can skip a line and bring it back; a line it says nothing about keeps its skip", async () => {
      const { svc } = await start(JSON.stringify({ reply: "Skipped A.", lines: [{ task: "A", minutes: 60, pane: 1, why: "w", skip: true }] }));
      await svc.discuss("skip task 1");
      expect(svc.get().plan!.lines[0]!.skip).toBe(true);
      const again = { reply: "ok", lines: [{ task: "A", minutes: 60, pane: 1, why: "w" }] };
      const { svc: other } = await start(JSON.stringify(again));
      await other.editLine(0, { skip: true });
      await other.discuss("move on");
      expect(other.get().plan!.lines[0]!.skip).toBe(true);
      const { svc: back } = await start(JSON.stringify({ ...again, lines: [{ ...again.lines[0], skip: false }] }));
      await back.editLine(0, { skip: true });
      await back.discuss("bring task 1 back");
      expect(back.get().plan!.lines[0]!.skip).toBeUndefined();
    });

    test("a skipped line can be un-skipped, and stays skipped when the model rewrites the list", async () => {
      const { svc } = await start(good);
      expect(await svc.editLine(0, { skip: true })).toBeNull();
      expect(svc.get().plan!.lines[0]!.skip).toBe(true);
      const plan = svc.get().plan!;
      const rewritten = { ...plan, lines: plan.lines.map(({ skip: _skip, ...l }) => l) };
      expect(carrySkips(rewritten, plan).lines.map((l) => !!l.skip)).toEqual(plan.lines.map((_, i) => i === 0));
      expect(await svc.editLine(0, { skip: false })).toBeNull();
      expect("skip" in svc.get().plan!.lines[0]!).toBe(false);
    });
  });

  test("turned on after today's time, it waits for tomorrow instead of planning at once", async () => {
    const clock = { now: Date.UTC(2026, 11, 11, 12, 0) };
    const { svc, asks } = make(good, clock);
    svc.save(settings);
    expect(await svc.tick()).toBe(false);
    expect(asks()).toBe(0);
  });
});
