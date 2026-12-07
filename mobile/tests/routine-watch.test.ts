import { describe, expect, test } from "bun:test";
import type { PushPayload } from "../push.ts";
import type { RoutineRun } from "../routine-runs.ts";
import { RoutineWatch } from "../routine-watch.ts";

const run = (o: Partial<RoutineRun> = {}): RoutineRun => ({
  routine: "jira-triage", key: "2026-12-07", status: "failed", manual: false,
  asked: false, started: "2026-12-07T09:00:00+08:00", finished: "2026-12-07T09:01:00+08:00", error: null, steps: [], ...o,
});

function setup(initial: RoutineRun[]) {
  let current = initial;
  const sent: PushPayload[] = [];
  const watch = new RoutineWatch(async (p) => { sent.push(p); return 1; }, () => current);
  return { watch, sent, set: (r: RoutineRun[]) => { current = r; } };
}

describe("RoutineWatch", () => {
  test("a failure that was already there at startup is not announced", async () => {
    const { watch, sent } = setup([run()]);
    expect(await watch.check()).toBe(0);
    expect(sent).toHaveLength(0);
  });

  test("a run that fails after startup is announced once, naming the failed step and why", async () => {
    const { watch, sent, set } = setup([run({ status: "done" })]);
    await watch.check();
    set([run({ steps: [{ id: "scan", status: "done", items: 3 }, { id: "post", status: "failed", error: "login expired" }] })]);
    await watch.check();
    await watch.check();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ title: "Routine failed: jira-triage", body: "Stopped at post after 1 step done: login expired", view: "inbox", kind: "gate", paneId: null, routine: "jira-triage", actions: [{ action: "routine:retry", title: "Retry" }] });
  });

  test("a failure at the first step does not claim any step was done", async () => {
    const { watch, sent, set } = setup([]);
    await watch.check();
    set([run({ steps: [{ id: "scan", status: "failed", error: "no login" }, { id: "post", status: "pending" }] })]);
    await watch.check();
    expect(sent[0]?.body).toBe("Stopped at scan: no login");
  });

  test("a retry that fails again is announced again, a run still running is not", async () => {
    const { watch, sent, set } = setup([]);
    await watch.check();
    set([run({ error: "boom" })]);
    await watch.check();
    set([run({ status: "running", finished: null })]);
    await watch.check();
    set([run({ finished: "2026-12-07T09:30:00+08:00", error: "boom" })]);
    await watch.check();
    expect(sent.map((p) => p.body)).toEqual(["Run failed: boom", "Run failed: boom"]);
  });

  const stuck = (o: Partial<RoutineRun> = {}) => run({ status: "running", finished: null, live: false, current: { step: "build", since: "2026-12-07T09:00:30+08:00" }, ...o });

  test("a run nothing advances is announced on the second look that finds it stuck, once", async () => {
    const { watch, sent, set } = setup([]);
    await watch.check();
    set([stuck()]);
    await watch.check();
    expect(sent).toHaveLength(0);
    await watch.check();
    await watch.check();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ title: "Routine stuck: jira-triage", body: "Stopped without finishing build: nothing is running it.", view: "inbox", routine: "jira-triage" });
  });

  test("a run that is moving again before the second look, one with a lock, and one stuck at startup are not announced", async () => {
    const { watch, sent, set } = setup([stuck({ key: "old" })]);
    await watch.check();
    set([stuck()]);
    await watch.check();
    set([stuck({ live: true })]);
    await watch.check();
    set([stuck({ key: "old" })]);
    await watch.check();
    await watch.check();
    expect(sent).toHaveLength(0);
  });

  test("a run started by hand that finishes after startup is announced once with what it did; a scheduled one stays quiet", async () => {
    const { watch, sent, set } = setup([run({ status: "done", manual: true, key: "old" })]);
    await watch.check();
    const steps = [{ id: "scan", status: "done" }, { id: "post", status: "done" }, { id: "mail", status: "skipped" }];
    set([run({ status: "done", manual: true, key: "old" }), run({ status: "done", manual: true, key: "new", steps }), run({ status: "done", manual: false, key: "sched", steps })]);
    await watch.check();
    await watch.check();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ title: "Routine finished: jira-triage", body: "Finished in 1m: 2 steps done, 1 skipped.", view: "inbox", paneId: null, routine: "jira-triage" });
  });

  test("a run that asked a question finishes with a push that ends with what its last step printed, wherever it was started", async () => {
    const { watch, sent, set } = setup([]);
    await watch.check();
    const steps = [{ id: "approve", status: "done" }, { id: "commit", status: "done" }];
    set([run({ status: "done", asked: true, key: "q", steps, result: "abc1234 feat: x · CI: success" }), run({ status: "done", key: "plain", steps })]);
    await watch.check();
    expect(sent).toHaveLength(1);
    expect(sent[0]?.body).toBe("Finished in 1m: 2 steps done.\nabc1234 feat: x · CI: success");
  });

  test("a finish whose CI did not pass says so in the title, and one still building or without CI does not", async () => {
    const { watch, sent, set } = setup([]);
    await watch.check();
    const steps = [{ id: "commit", status: "done" }];
    set([
      run({ status: "done", asked: true, key: "red", routine: "red", steps, result: "abc1234 feat: x · CI: failure (run 9)" }),
      run({ status: "done", asked: true, key: "wait", routine: "wait", steps, result: "abc1234 feat: x · CI: in_progress" }),
      run({ status: "done", asked: true, key: "none", routine: "none", steps, result: "Nothing new to commit" }),
      run({ status: "done", manual: true, key: "hand", routine: "hand", steps, result: "abc1234 · CI: failure" }),
    ]);
    await watch.check();
    expect(sent.map((p) => p.title).sort()).toEqual(["Routine finished, CI failed: red", "Routine finished: hand", "Routine finished: none", "Routine finished: wait"]);
  });

  test("a hand-started run that asked nothing gets no output line, and an empty output adds nothing", async () => {
    const { watch, sent, set } = setup([]);
    await watch.check();
    set([run({ status: "done", manual: true, key: "m", steps: [{ id: "scan", status: "done" }], result: "should not appear" })]);
    await watch.check();
    expect(sent[0]?.body).toBe("Finished in 1m: 1 step done.");
  });

  test("a hand-started run whose every step was skipped says nothing ran", async () => {
    const { watch, sent, set } = setup([]);
    await watch.check();
    set([run({ status: "done", manual: true, steps: [{ id: "a", status: "skipped" }, { id: "b", status: "skipped" }] })]);
    await watch.check();
    expect(sent[0]?.body).toBe("Finished, but nothing ran: every step was skipped.");
  });

  test("a finished push says how long the run took, and says nothing of an instant one", async () => {
    const { watch, sent, set } = setup([]);
    await watch.check();
    const one = [{ id: "scan", status: "done" }];
    const at = (key: string, finished: string) => run({ status: "done", manual: true, key, steps: one, finished });
    set([at("s", "2026-12-07T09:00:40+08:00"), at("h", "2026-12-07T11:05:00+08:00"), at("i", "2026-12-07T09:00:02+08:00")]);
    await watch.check();
    expect(sent.map((p) => p.body)).toEqual(["Finished in 40s: 1 step done.", "Finished in 2h 5m: 1 step done.", "Finished: 1 step done."]);
  });

  test("a finished push names how many items a list step produced, even none", async () => {
    const { watch, sent, set } = setup([]);
    await watch.check();
    const steps = [{ id: "scan", status: "done", items: 3 }, { id: "pick", status: "done", items: 0 }, { id: "post", status: "done" }, { id: "old", status: "failed", items: 9 }];
    set([run({ status: "done", manual: true, key: "k", steps })]);
    await watch.check();
    expect(sent[0]?.body).toBe("Finished in 1m: 3 steps done. scan: 3 items, pick: 0 items.");
  });
});
