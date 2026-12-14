import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleRoutines } from "../routine-routes.ts";
import { usualMs, withPrevious } from "../routine-previous.ts";
import { listRoutineRuns, parseRun, routineHistory, taskLabel } from "../routine-runs.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-routine-runs-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const TOKEN = "tok";
const bin = join(tmp, "fake-em");
const calls = join(tmp, "calls.txt");
writeFileSync(bin, `#!/bin/sh\necho "$@" >> ${calls}\nif [ "$2" = "stop" ]; then echo "jira: stopping run k2"; fi\n`);
chmodSync(bin, 0o755);

const run = (o: Record<string, unknown>) => ({ routine: "r", key: "2026-12-07", manual: false, started: "2026-12-07T09:00:00+08:00", status: "done", steps: {}, ...o });
const put = (routine: string, key: string, o: Record<string, unknown>, mtime?: number) => {
  const dir = join(tmp, "runs", routine);
  mkdirSync(dir, { recursive: true });
  const f = join(dir, `${key}.json`);
  writeFileSync(f, JSON.stringify(run({ routine, key, ...o })));
  if (mtime) utimesSync(f, mtime, mtime);
};
const req = (method: string, path: string, body?: unknown) => new Request(`http://x${path}`, { method, headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const call = (method: string, path: string, body?: unknown) => handleRoutines(req(method, path, body), new URL(`http://x${path}`), TOKEN);
// The child is detached, so wait for its marker file; an absent one is only believed after the full wait.
const started = async (expectSome = true) => {
  for (let i = 0; i < 40; i++) {
    try { return readFileSync(calls, "utf8"); } catch { await Bun.sleep(i === 39 || !expectSome ? 0 : 75); if (!expectSome) break; }
  }
  return "";
};

beforeEach(() => {
  rmSync(join(tmp, "runs"), { recursive: true, force: true });
  rmSync(calls, { force: true });
  process.env.EM_ROUTINES_STATE = tmp;
  process.env.EM_ROUTINE_BIN = bin;
});

describe("reading runs", () => {
  test("only the newest run of each routine is listed, steps in execution order", () => {
    put("jira", "old", { status: "failed" }, 1_000);
    put("jira", "new", { status: "waiting", started: "2026-12-07T10:00:00+08:00", steps: { pick: { status: "waiting", started: "2026-12-07T10:00:02+08:00" }, scan: { status: "done", started: "2026-12-07T10:00:01+08:00" } } }, 2_000);
    const runs = listRoutineRuns();
    expect(runs.map((r) => `${r.routine}:${r.key}`)).toEqual(["jira:new"]);
    expect(runs[0]!.steps.map((s) => s.id)).toEqual(["scan", "pick"]);
  });

  test("a run that put a question to the person is marked asked, and a finished run carries the end of its last step's output as its result", () => {
    put("q", "k1", { steps: { approve: { status: "done", gate: "q-k1-approve", started: "2026-12-07T09:01:00Z" }, commit: { status: "done", out: "building\n\nabc1234 feat: x\nCI: success\n", started: "2026-12-07T09:02:00Z" } } });
    put("p", "k2", { steps: { scan: { status: "done", out: "ok" } } });
    const byName = (n: string) => listRoutineRuns().find((r) => r.routine === n)!;
    expect(byName("q").asked).toBe(true);
    expect(byName("p").asked).toBe(false);
    expect(byName("q").result).toBe("abc1234 feat: x · CI: success");
    expect(byName("p").result).toBe("ok");
    put("f", "k3", { status: "failed", steps: { go: { status: "done", out: "half done" } } });
    expect(byName("f").result).toBeUndefined();
  });

  test("a step carries how many items it produced, not the items themselves", () => {
    const r = parseRun(JSON.stringify(run({ steps: { scan: { status: "done", items: [{ key: "A", secret: "x" }, { key: "B" }] }, pick: { status: "waiting" } } })))!;
    expect(r.steps).toEqual([{ id: "pick", status: "waiting" }, { id: "scan", status: "done", items: 2 }]);
    const asked = parseRun(JSON.stringify(run({ steps: { pick: { status: "waiting", started: "2026-12-07T09:07:00Z" }, scan: { status: "done", started: "2026-12-07T09:00:00Z" } } })))!;
    expect(asked.steps.map((s) => s.since)).toEqual([undefined, "2026-12-07T09:07:00Z"]);
  });

  test("a step waiting to be tried again carries when; the time of a step that is not waiting is left out", () => {
    const r = parseRun(JSON.stringify(run({ steps: { a: { status: "retry", not_before: "2026-12-07T09:05:00+08:00", error: "rate limited: x" }, b: { status: "done", not_before: "2026-12-07T09:05:00+08:00" } } })))!;
    expect(r.steps).toEqual([{ id: "a", status: "retry", error: "rate limited: x", retryAt: "2026-12-07T09:05:00+08:00" }, { id: "b", status: "done" }]);
  });

  test("a damaged or foreign file is skipped for the next newest", () => {
    put("a", "good", {}, 1_000);
    writeFileSync(join(tmp, "runs", "a", "bad.json"), "{nope");
    utimesSync(join(tmp, "runs", "a", "bad.json"), 2_000, 2_000);
    expect(listRoutineRuns().map((r) => r.key)).toEqual(["good"]);
    expect(parseRun(JSON.stringify({ routine: "x", key: "k", status: "exploded" }))).toBeNull();
  });

  test("no state folder is an empty list, and long error text is capped", () => {
    expect(listRoutineRuns()).toEqual([]);
    put("big", "k", { status: "failed", error: "x".repeat(5000) });
    expect(listRoutineRuns()[0]!.error!.length).toBe(400);
  });
});

describe("a looping routine's task", () => {
  const raw = (task: unknown) => JSON.stringify({ routine: "r", key: "k", status: "done", started: "2026-12-07T09:00:00+08:00", steps: {}, task });
  test("a run shows which task it works, named by the task's own text or a common field", () => {
    expect(parseRun(raw({ value: "fix login", index: 2, total: 5, pass: 3 }))!.task).toEqual({ index: 2, total: 5, pass: 3, label: "fix login" });
    expect(parseRun(raw({ value: { task_id: "PKF-1", description: "Add filter", n: 4 }, index: 1, total: 1, pass: 1 }))!.task!.label).toBe("Add filter");
    expect(parseRun(raw({ value: { n: 4, note: "x" }, index: 1, total: 1, pass: 1 }))!.task!.label).toBe("x");
    expect(taskLabel({ n: 4 })).toBe("");
    expect(taskLabel("x".repeat(200)).length).toBe(80);
  });

  test("a run without a loop, or with a damaged task, has none", () => {
    expect(parseRun(raw(undefined))!.task).toBeUndefined();
    expect(parseRun(raw({ value: "a", index: "1" }))!.task).toBeUndefined();
  });
});

describe("starting from the phone", () => {
  test("retry starts `em routine retry` for a failed run only", async () => {
    put("jira", "k", { status: "done" });
    expect((await call("POST", "/api/routines/jira/retry"))!.status).toBe(409);
    put("jira", "k2", { status: "failed" }, Date.now() / 1000 + 10);
    expect((await call("POST", "/api/routines/jira/retry"))!.status).toBe(200);
    expect((await started()).trim()).toBe("routine retry jira");
  });

  test("run now is refused while a run is live, and a name cannot carry arguments", async () => {
    put("jira", "k", { status: "waiting" });
    expect((await call("POST", "/api/routines/jira/run"))!.status).toBe(409);
    expect((await call("POST", "/api/routines/--help%20x/run"))!.status).toBe(400);
    expect(await started(false)).toBe("");
  });

  test("stop starts `em routine stop` only while a run is live", async () => {
    put("jira", "k", { status: "done" });
    expect((await call("POST", "/api/routines/jira/stop"))!.status).toBe(409);
    expect(await started(false)).toBe("");
    put("jira", "k2", { status: "running" }, Date.now() / 1000 + 10);
    expect((await call("POST", "/api/routines/jira/stop"))!.status).toBe(200);
    expect((await started()).trim()).toBe("routine stop jira");
  });

  test("a finished routine can be run again; starting needs the token", async () => {
    put("jira", "k", { status: "done" });
    expect((await call("POST", "/api/routines/jira/run"))!.status).toBe(200);
    expect((await started()).trim()).toBe("routine run jira");
    const noAuth = await handleRoutines(new Request("http://x/api/routines/jira/run", { method: "POST" }), new URL("http://x/api/routines/jira/run"), TOKEN);
    expect(noAuth!.status).toBe(401);
  });
});

describe("the stop's answer", () => {
  test("a stop carries em's line so the phone can show what the stop did", async () => {
    put("jira", "k", { status: "running" }, Date.now() / 1000 + 10);
    const res = await (await call("POST", "/api/routines/jira/stop"))!.json();
    expect(res).toEqual({ ok: true, note: "jira: stopping run k2" });
  });

  test("an em that refuses the stop answers with its reason, not a silent ok", async () => {
    const bad = join(tmp, "fake-em-refuses");
    writeFileSync(bad, "#!/bin/sh\necho \"no run in progress\" >&2\nexit 1\n");
    chmodSync(bad, 0o755);
    process.env.EM_ROUTINE_BIN = bad;
    put("jira", "k", { status: "running" }, Date.now() / 1000 + 10);
    const res = await call("POST", "/api/routines/jira/stop");
    expect(res!.status).toBe(500);
    expect(await res!.json()).toEqual({ ok: false, error: "no run in progress" });
  });
});

describe("pausing from the phone", () => {
  test("pause passes a length from a short list, resume passes none", async () => {
    expect((await call("POST", "/api/routines/jira/pause", { hold: "7d" }))!.status).toBe(200);
    expect((await started()).trim()).toBe("routine pause jira --for 7d");
    rmSync(calls, { force: true });
    expect((await call("POST", "/api/routines/jira/resume"))!.status).toBe(200);
    expect((await started()).trim()).toBe("routine resume jira");
  });

  test("a length that is not on the list, or on anything but pause, never reaches em", async () => {
    expect((await call("POST", "/api/routines/jira/pause", { hold: "--until=x" }))!.status).toBe(400);
    expect((await call("POST", "/api/routines/jira/pause", { hold: "9999d" }))!.status).toBe(400);
    expect((await started(false)).trim()).toBe("");
  });

  test("a pause with no length lasts until it is resumed", async () => {
    expect((await call("POST", "/api/routines/jira/pause", {}))!.status).toBe(200);
    expect((await started()).trim()).toBe("routine pause jira");
  });
});

describe("history of one routine", () => {
  test("the last runs, newest first, capped, and an unreadable file is skipped", () => {
    for (let i = 0; i < 12; i++) put("r", `k${i}`, { status: i === 5 ? "failed" : "done" }, 1_700_000_000 + i);
    writeFileSync(join(tmp, "runs", "r", "junk.json"), "{nope");
    utimesSync(join(tmp, "runs", "r", "junk.json"), 1_700_000_100, 1_700_000_100);
    const h = routineHistory("r");
    expect(h.map((r) => r.key)).toEqual(["k11", "k10", "k9", "k8", "k7", "k6", "k5", "k4", "k3", "k2"]);
    expect(h[6]!.status).toBe("failed");
  });

  test("a bad name or an unknown routine has no history, and only that routine's runs are listed", () => {
    put("r", "a", {});
    put("other", "b", {});
    expect(routineHistory("../r")).toEqual([]);
    expect(routineHistory("nope")).toEqual([]);
    expect(routineHistory("r").map((r) => r.key)).toEqual(["a"]);
  });

  test("the route lists them for a signed-in phone and refuses a stranger", async () => {
    put("r", "a", {});
    const ok = await call("GET", "/api/routines/r/runs");
    expect(((await ok!.json()) as { runs: unknown[] }).runs).toHaveLength(1);
    const r = await handleRoutines(new Request("http://x/api/routines/r/runs"), new URL("http://x/api/routines/r/runs"), TOKEN);
    expect(r!.status).toBe(401);
  });
});

describe("the result of the run before", () => {
  const out = (text: string) => ({ commit: { status: "done", out: text } });
  const prior = (n: number) => 1_800_000_000 + n;

  test("a running pass carries the newest finished run's result, skipping runs without one", () => {
    put("loop", "k1", { status: "done", steps: out("old\none") }, prior(1));
    put("loop", "k2", { status: "done", finished: "2026-12-07T09:04:00+08:00", steps: out("abc1234 feat: x\nCI: success") }, prior(2));
    put("loop", "k3", { status: "failed", error: "boom" }, prior(3));
    put("loop", "k4", { status: "running" }, prior(4));
    const r = withPrevious(listRoutineRuns())[0]!;
    expect(r.status).toBe("running");
    expect(r.previous).toEqual({ key: "k2", finished: "2026-12-07T09:04:00+08:00", result: "abc1234 feat: x · CI: success" });
  });

  test("a running run says how long finished runs usually take: the middle one, never from fewer than three, never counting runs that asked the person", () => {
    const took = (min: number) => ({ started: "2026-12-07T09:00:00+08:00", finished: `2026-12-07T09:${String(min).padStart(2, "0")}:00+08:00` });
    put("scan", "k1", { status: "done", ...took(4) }, prior(1));
    put("scan", "k2", { status: "done", ...took(30) }, prior(2));
    put("scan", "k3", { status: "running" }, prior(3));
    expect(withPrevious(listRoutineRuns())[0]!.usualMs).toBeUndefined();
    put("scan", "k0", { status: "done", ...took(6) }, prior(0));
    put("scan", "k5", { status: "done", ...took(1), steps: { approve: { status: "done", gate: "scan-k5-approve" } } }, prior(5));
    put("scan", "k4", { status: "running" }, prior(6));
    expect(withPrevious(listRoutineRuns()).find((r) => r.key === "k4")!.usualMs).toBe(6 * 60_000);
    expect(usualMs([])).toBeUndefined();
  });

  test("a failed run says how many failed in a row, only from two, and a run in between ends the streak", () => {
    put("jira", "k1", { status: "failed" }, prior(1));
    expect(withPrevious(listRoutineRuns())[0]!.failedInRow).toBeUndefined();
    put("jira", "k2", { status: "failed" }, prior(2));
    put("jira", "k3", { status: "failed" }, prior(3));
    expect(withPrevious(listRoutineRuns())[0]!.failedInRow).toBe(3);
    put("jira", "k4", { status: "done", steps: out("ok") }, prior(4));
    put("jira", "k5", { status: "failed" }, prior(5));
    expect(withPrevious(listRoutineRuns())[0]!.failedInRow).toBeUndefined();
  });

  test("a finished run speaks for itself, and a routine that never finished one has no previous", () => {
    put("a", "k1", { status: "done", steps: out("fine") }, prior(1));
    put("b", "k1", { status: "running" }, prior(1));
    const byName = (n: string) => withPrevious(listRoutineRuns()).find((r) => r.routine === n)!;
    expect(byName("a").previous).toBeUndefined();
    expect(byName("b").previous).toBeUndefined();
  });
});
