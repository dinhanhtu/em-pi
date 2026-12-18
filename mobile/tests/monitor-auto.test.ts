import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AutoRunner, autoText, lowQuota } from "../monitor-auto.ts";
import { planPrompt, quotaLines, type Plan, type PlanLine } from "../monitor-plan.ts";
import type { Monitor, MonPane } from "../monitor.ts";
import type { PushPayload } from "../push.ts";
import type { QuotaSnapshot } from "../quota.ts";

const pane = (over: Partial<MonPane>): MonPane => ({ paneId: "%1", name: "api", folder: "api", agent: "claude", status: "idle", forMs: 5 * 60_000, model: null, contextPercent: null, branch: "main", changed: 0, ahead: 0, lastPrompt: null, ...over });
const line = (over: Partial<PlanLine>): PlanLine => ({ task: "T", taskId: null, project: "api", minutes: 30, paneId: "%1", pane: "api", stage: 1, why: "", ...over });
const quota = (remaining: number, key: "5h" | "7d" = "7d"): QuotaSnapshot => ({ fetchedAt: 1, providers: [{ id: "claude", label: "Claude", windows: [{ key, remaining, resetsAt: null }] }] });

/** An AutoRunner on fakes: panes change by editing `world.panes`, time by `world.now`. */
function rig(lines: PlanLine[], q: QuotaSnapshot = quota(80)) {
  const world = { now: 1_000_000, panes: [pane({}), pane({ paneId: "%2", name: "web", folder: "web" })], quota: q, plan: null as Plan | null };
  const typed: [string, string][] = [];
  const pushed: PushPayload[] = [];
  const plans = {
    get: () => ({ settings: { enabled: true, time: "17:30", tz: "Asia/Bangkok", notify: true, model: "", paneIds: null, lastDay: "" }, plan: world.plan, status: { state: "idle" as const } }),
    generate: async () => ((world.plan = { for: "2026-12-12", madeAt: world.now, summary: "s", lines }), true),
  };
  const run = new AutoRunner(
    plans as never,
    async (p) => (pushed.push(p), 1),
    async () => ({ at: 0, panes: world.panes, projects: [], issues: [], open: [], failedBoards: [] }) as Monitor,
    async () => world.quota,
    async (id, text) => (typed.push([id, text]), { ok: true as const }),
    join(mkdtempSync(join(tmpdir(), "auto-")), "auto.json"),
    () => world.now,
    () => null,
  );
  const set = (id: string, over: Partial<MonPane>) => (world.panes = world.panes.map((p) => (p.paneId === id ? { ...p, ...over } : p)));
  return { run, world, typed, pushed, set };
}

describe("quota in the plan prompt", () => {
  test("says what is left and when it resets, and tells the model to size the day to it", () => {
    const text = quotaLines([{ id: "claude", label: "Claude", windows: [{ key: "5h", remaining: 12, resetsAt: 1000 + 90 * 60 }] }], 1_000_000);
    expect(text.join("\n")).toContain("Claude");
    expect(text.join("\n")).toContain("12%");
    const prompt = planPrompt({ at: 0, panes: [pane({})], projects: [], issues: [], open: [], failedBoards: [] }, "2026-12-12", [{ id: "claude", label: "Claude", windows: [{ key: "7d", remaining: 7, resetsAt: null }] }], 1_000_000);
    expect(prompt).toContain("Quota left");
    expect(prompt).toContain("7%");
  });
});

describe("lowQuota", () => {
  test("names the pane whose account is under 20 %, and is silent with healthy or unknown quota", () => {
    expect(lowQuota([pane({})], quota(15))).toBe("api: 7d quota 15% left");
    expect(lowQuota([pane({})], quota(60))).toBeNull();
    expect(lowQuota([pane({})], { fetchedAt: null, providers: [] })).toBeNull();
  });
});

describe("AutoRunner", () => {
  test("types a stage into each pane together, waits for them to go idle, then the next stage, then finishes", async () => {
    const { run, world, typed, pushed, set } = rig([line({ task: "A", stage: 1 }), line({ task: "B", stage: 1, paneId: "%2", pane: "web" }), line({ task: "C", stage: 2 })]);
    await run.start();
    expect(typed.map(([id]) => id)).toEqual(["%1", "%2"]);
    expect(typed[0]![1]).toContain("stage 1");
    set("%1", { status: "working" });
    set("%2", { status: "working" });
    world.now += 20_000;
    await run.tick();
    expect(run.get().stage).toBe(1);
    set("%1", { status: "idle", forMs: 20_000 });
    await run.tick();
    expect(run.get().stage).toBe(1); // %2 still works
    set("%2", { status: "idle", forMs: 20_000 });
    await run.tick();
    expect(run.get().stage).toBe(2);
    await run.tick();
    expect(typed).toHaveLength(3);
    expect(typed[2]).toEqual(["%1", expect.stringContaining("stage 2")]);
    set("%1", { status: "working" });
    await run.tick();
    set("%1", { status: "idle", forMs: 20_000 });
    await run.tick();
    expect(run.get().state).toBe("done");
    expect(pushed.map((p) => p.kind)).toEqual(["finish"]);
  });

  test("a skipped task is not typed, and a stage with only skipped tasks is passed by", async () => {
    const { run, typed, set } = rig([line({ task: "A", stage: 1, skip: true }), line({ task: "B", stage: 2 }), line({ task: "C", stage: 2, skip: true })]);
    await run.start();
    expect(run.get().stage).toBe(2);
    expect(typed).toHaveLength(1);
    expect(typed[0]![1]).toContain("B");
    expect(typed[0]![1]).not.toContain("A");
    expect(typed[0]![1]).not.toContain("C");
    set("%1", { status: "idle" });
  });

  test("a pane that was never seen working is given 90 s before an idle screen counts as finished", async () => {
    const { run, world } = rig([line({ stage: 1 }), line({ stage: 2 })]);
    await run.start();
    world.now += 30_000;
    await run.tick();
    expect(run.get().stage).toBe(1);
    world.now += 61_000;
    await run.tick();
    expect(run.get().stage).toBe(2);
  });

  test("stops and notifies when a pane it uses waits for the person", async () => {
    const { run, pushed, set, typed } = rig([line({ stage: 1 })]);
    await run.start();
    set("%1", { status: "attention" });
    await run.tick();
    expect(run.get().state).toBe("stopped");
    expect(run.get().message).toBe("api waits for you.");
    expect(pushed.map((p) => p.kind)).toEqual(["needs"]);
    await run.tick();
    expect(typed).toHaveLength(1);
  });

  test("stops when the account a pane uses drops under 20 %, but not for a pane that is not part of the plan", async () => {
    const { run, world, pushed, set } = rig([line({ stage: 1 })]);
    await run.start();
    set("%1", { status: "working" });
    world.quota = { fetchedAt: 2, providers: [{ id: "claude", label: "Claude", windows: [{ key: "5h", remaining: 9, resetsAt: null }] }] };
    await run.tick();
    expect(run.get().state).toBe("stopped");
    expect(run.get().message).toBe("api: 5h quota 9% left");
    expect(pushed.map((p) => p.kind)).toEqual(["quota"]);
  });

  test("does not start when the quota is already low", async () => {
    const { run, typed, pushed } = rig([line({})], quota(10));
    await run.start();
    expect(run.get().state).toBe("stopped");
    expect(run.get().message).toStartWith("Not started:");
    expect(typed).toEqual([]);
    expect(pushed.map((p) => p.kind)).toEqual(["quota"]);
  });

  test("a plan written meanwhile ends the run without typing more", async () => {
    const { run, world, typed } = rig([line({ stage: 1 }), line({ stage: 2 })]);
    await run.start();
    world.plan = { ...world.plan!, madeAt: world.now + 5 };
    await run.tick();
    expect(run.get().state).toBe("stopped");
    expect(typed).toHaveLength(1);
  });

  test("a pane that was closed counts as finished, and tasks with no pane are reported at the end", async () => {
    const { run, world, set } = rig([line({ stage: 1, paneId: "%2", pane: "web" }), line({ stage: 2 }), line({ paneId: null, pane: null, stage: 2 })]);
    await run.start();
    world.panes = world.panes.filter((p) => p.paneId !== "%2");
    await run.tick();
    expect(run.get().stage).toBe(2);
    await run.tick();
    set("%1", { status: "working" });
    await run.tick();
    set("%1", { status: "idle", forMs: 20_000 });
    await run.tick();
    expect(run.get()).toMatchObject({ state: "done", message: "All stages ran; 1 task has no pane yet." });
  });

  test("Stop ends a run and nothing more is typed; a plan with no pane never starts", async () => {
    const a = rig([line({ stage: 1 }), line({ stage: 2 })]);
    await a.run.start();
    await a.run.halt();
    a.set("%1", { forMs: 200_000 });
    a.world.now += 200_000;
    await a.run.tick();
    expect(a.run.get()).toMatchObject({ state: "stopped", message: "Stopped by you." });
    expect(a.typed).toHaveLength(1);
    expect(a.pushed).toEqual([]);

    const b = rig([line({ paneId: null, pane: null })]);
    await b.run.start();
    expect(b.run.get().state).toBe("stopped");
    expect(b.typed).toEqual([]);
  });

  test("a second start while a run is going does nothing", async () => {
    const { run, typed } = rig([line({})]);
    expect(await run.start()).toBe(true);
    expect(await run.start()).toBe(false);
    expect(typed).toHaveLength(1);
  });
});

describe("autoText", () => {
  test("numbers the tasks in order with their task id and size, and says to stop after them", () => {
    const t = autoText([line({ task: "Fix", taskId: "X-1", minutes: 45 }), line({ task: "Test" })], "2026-12-12", 2);
    expect(t).toContain("stage 2");
    expect(t).toContain("1. Fix (task X-1), about 45 min");
    expect(t).toContain("2. Test, about 30 min");
    expect(t).toContain("stop and wait");
  });
});
