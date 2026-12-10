import { describe, expect, test } from "bun:test";
import { flowNodes, hasOutput } from "../web/src/routineFlow.ts";
import type { PlanStep, RoutineRun } from "../web/src/types.ts";

const plan: PlanStep[] = [
  { id: "scan", kind: "http", what: "GET https://x.test", timeout: "30m", retries: 2 },
  { id: "each", kind: "each", what: "over items", timeout: "30m", steps: [{ id: "one", kind: "sh", what: "echo", timeout: null }, { id: "two", kind: "sh", what: "echo", timeout: null, on_error: "continue" }] },
  { id: "ask", kind: "gate", what: "", timeout: null },
  { id: "post", kind: "run", what: "", timeout: "5m" },
];
const run = (o: Partial<RoutineRun>): RoutineRun => ({ routine: "r", key: "k", status: "done", manual: false, started: "2026-12-07T09:00:00Z", finished: null, error: null, steps: [], ...o });
const states = (ns: ReturnType<typeof flowNodes>) => ns.map((n) => `${n.id}:${n.state}`);

describe("the plan as a flow", () => {
  test("with no run every step is just planned; a loop's body follows it one level in", () => {
    const ns = flowNodes(plan);
    expect(states(ns)).toEqual(["scan:plan", "each:plan", "one:plan", "two:plan", "ask:plan", "post:plan"]);
    expect(ns.map((n) => n.depth)).toEqual([0, 0, 1, 1, 0, 0]);
    expect(ns[0]!.facts).toBe("30m · 2 retries");
    expect(ns[3]!.facts).toBe("carries on");
  });

  test("a failed run colours what ran, what failed, and what it never reached", () => {
    const r = run({ status: "failed", steps: [{ id: "scan", status: "done" }, { id: "each", status: "failed", items: 3 }, { id: "one", status: "ok" }] });
    expect(states(flowNodes(plan, r))).toEqual(["scan:done", "each:failed", "one:done", "two:", "ask:todo", "post:todo"]);
    expect(flowNodes(plan, r)[1]!.facts).toBe("30m · 3 items");
    expect(flowNodes(plan, run({ steps: [{ id: "scan", status: "failed", error: "exit 1" }] }))[0]!.error).toBe("exit 1");
    expect(flowNodes(plan, r)[0]!.error).toBeUndefined();
  });

  test("the running step wins over its recorded status; skipped, waiting and retry keep their own", () => {
    const r = run({ status: "running", steps: [{ id: "scan", status: "skipped" }, { id: "each", status: "retry" }, { id: "ask", status: "waiting" }, { id: "post", status: "pending" }] });
    expect(states(flowNodes(plan, r, "ask"))).toEqual(["scan:skipped", "each:retry", "one:", "two:", "ask:running", "post:running"]);
    expect(states(flowNodes(plan, r)).slice(4)).toEqual(["ask:waiting", "post:running"]);
  });

  test("no plan, no nodes", () => {
    expect(flowNodes(undefined, run({}))).toEqual([]);
  });
});

test("only a step the run began can show output", () => {
  expect(["plan", "todo", "skipped", ""].some((s) => hasOutput(s as never))).toBe(false);
  expect(["running", "done", "failed", "waiting", "retry"].every((s) => hasOutput(s as never))).toBe(true);
});
