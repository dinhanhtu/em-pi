import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isStuck, lockHeld, withLive } from "../routine-live.ts";
import { parseRun } from "../routine-runs.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-routine-live-"));
const old = process.env.EM_ROUTINES_STATE;
process.env.EM_ROUTINES_STATE = tmp;
afterAll(() => {
  rmSync(tmp, { recursive: true, force: true });
  if (old === undefined) delete process.env.EM_ROUTINES_STATE; else process.env.EM_ROUTINES_STATE = old;
});
mkdirSync(join(tmp, "locks"));
const lock = (name: string, pid: string, ageMs = 0) => {
  const f = join(tmp, "locks", `${name}.lock`);
  writeFileSync(f, pid);
  const t = new Date(Date.now() - ageMs);
  utimesSync(f, t, t);
};

describe("is anything working on a run", () => {
  test("a lock held by a process that exists is live; no lock, a dead process or an old lock is not", () => {
    lock("alive", String(process.pid));
    lock("dead", "999999999");
    lock("old", String(process.pid), 7 * 3600_000);
    expect(lockHeld("alive")).toBe(true);
    expect(lockHeld("dead")).toBe(false);
    expect(lockHeld("old")).toBe(false);
    expect(lockHeld("never")).toBe(false);
  });

  test("a routine name is turned into the engine's file name before the lock is looked for", () => {
    lock("my_routine.v2", String(process.pid));
    expect(lockHeld("my routine.v2")).toBe(true);
  });

  test("only a run marked running is given a live flag, and the command it is running is read from the file", () => {
    lock("r", String(process.pid));
    const running = parseRun(JSON.stringify({ routine: "r", key: "k", status: "running", started: "2026-12-07T09:00:00Z", current: { step: "fix/implement", since: "2026-12-07T09:01:00Z" }, steps: {} }))!;
    expect(running.current).toEqual({ step: "fix/implement", since: "2026-12-07T09:01:00Z" });
    expect(withLive(running).live).toBe(true);
    const done = parseRun(JSON.stringify({ routine: "r", key: "k", status: "done", started: "2026-12-07T09:00:00Z", steps: {} }))!;
    expect(withLive(done).live).toBeUndefined();
    expect(parseRun(JSON.stringify({ routine: "r", key: "k", status: "running", started: "x", current: { step: 5 }, steps: {} }))!.current).toBeUndefined();
  });
});

describe("isStuck", () => {
  const NOW = Date.parse("2026-12-07T09:20:00Z");
  const run = (o: Record<string, unknown>) => ({ ...parseRun(JSON.stringify({ routine: "r", key: "k", status: "running", started: "2026-12-07T09:00:00Z", steps: {} }))!, live: false, ...o });
  test("a named command with no lock is stuck; with a lock it is not", () => {
    expect(isStuck(run({ current: { step: "a", since: "x" } }), NOW)).toBe(true);
    expect(isStuck(run({ current: { step: "a", since: "x" }, live: true }), NOW)).toBe(false);
  });
  test("a run with no step for over 15 minutes is stuck; a younger one, one with steps, and one not running are not", () => {
    expect(isStuck(run({}), NOW)).toBe(true);
    expect(isStuck(run({}), Date.parse("2026-12-07T09:10:00Z"))).toBe(false);
    expect(isStuck(run({ steps: [{ id: "a", status: "done" }] }), NOW)).toBe(false);
    expect(isStuck(run({ status: "done" }), NOW)).toBe(false);
  });
});

test("a step that ended carries how long it ran", () => {
  const run = parseRun(JSON.stringify({ routine: "r", key: "k", status: "done", started: "x", steps: {
    a: { status: "done", started: "2026-12-10T14:05:00+08:00", ended: "2026-12-10T14:06:30+08:00" },
    b: { status: "pending", started: "2026-12-10T14:06:30+08:00" },
    c: { status: "done", started: "garbage", ended: "2026-12-10T14:06:30+08:00" },
  } }))!;
  expect(run.steps.map((s) => (s as { took?: number }).took)).toEqual([90_000, undefined, undefined]);
});

test("a loop of many passes keeps every step, so the steps after it are not shown as never reached", () => {
  const steps = Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`fix#${i}/commit`, { status: "done", started: `2026-12-10T14:${String(Math.floor(i / 60)).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}+08:00` }]));
  steps.push = { status: "done", started: "2026-12-10T15:00:00+08:00" };
  const run = parseRun(JSON.stringify({ routine: "r", key: "k", status: "done", started: "x", steps }))!;
  expect(run.steps.length).toBe(101);
  expect(run.steps.at(-1)!.id).toBe("push");
});
