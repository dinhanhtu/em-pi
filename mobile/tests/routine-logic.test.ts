import { describe, expect, test } from "bun:test";
import { canRetry, canRun, canStop, failureText, badFileRequest, fixRequest, INBOX_ALL, inProject, liveNote, skippedNote, projectAttention, projectChips, projectName, projectOf, routineSlug, inboxCount, inboxLabel, runCardTone, runLabel, loopLine, nextLine, planRows, runLine, saveRetryLabel, sortRuns, stopLabel, stopNoteText, clockOf, stepGroups, stepsCount, tookLabel, tabTitle, resultTone, resultNote, validProjectPick } from "../web/src/routineLogic.ts";
import { namesLinks, resultParts } from "../web/src/resultLinks.ts";
import type { RoutineRun } from "../web/src/types.ts";

const run = (o: Partial<RoutineRun>): RoutineRun => ({ routine: "r", key: "k", status: "done", manual: false, started: "2026-12-07T09:00:00Z", finished: null, error: null, steps: [], ...o });
const NOW = Date.parse("2026-12-07T09:12:00Z");

describe("routine cards", () => {
  test("a failed run names its step and why, and offers retry", () => {
    const r = run({ status: "failed", finished: "2026-12-07T09:00:00Z", steps: [{ id: "scan", status: "failed", error: "auth: the login was refused" }] });
    expect(runLine(r, NOW)).toBe("failed at scan · 12m ago");
    expect(failureText(r)).toBe("auth: the login was refused");
    expect(canRetry(r) && canRun(r)).toBe(true);
  });

  test("a waiting run counts from when its question was asked, not from when the run began; without that time it falls back to the start", () => {
    const asked = run({ status: "waiting", steps: [{ id: "done1", status: "done" }, { id: "approve", status: "waiting", since: "2026-12-07T09:07:00Z" }] });
    expect(runLine(asked, NOW)).toBe("waiting for you at approve · 5m ago");
    expect(runLine(run({ status: "waiting", steps: [{ id: "approve", status: "waiting", since: "soon" }] }), NOW)).toBe("waiting for you at approve · 12m ago");
  });

  test("a waiting run points at the question and cannot be started again", () => {
    const r = run({ status: "waiting", steps: [{ id: "scan", status: "done" }, { id: "pick", status: "waiting" }] });
    expect(runLine(r, NOW)).toBe("waiting for you at pick · 12m ago");
    expect(canRun(r) || canRetry(r)).toBe(false);
    expect(failureText(r)).toBeNull();
  });

  test("a finished run can only run again", () => {
    const r = run({ status: "done" });
    expect(runLine(r, NOW)).toBe("done · 12m ago");
    expect(canRun(r)).toBe(true);
    expect(canRetry(r)).toBe(false);
  });
});

import { fileName, neverRun, scheduleLine } from "../web/src/routineLogic.ts";

describe("routines that have not run", () => {
  const k = (name: string, o = {}) => ({ name, description: "", days: [], windows: [], repeat: null, steps: 1, ...o });
  test("only a defined routine without a run is listed, with its schedule", () => {
    expect(neverRun([k("a"), k("b")], [run({ routine: "a" })]).map((x) => x.name)).toEqual(["b"]);
    expect(scheduleLine(k("a", { days: ["mon", "tue"], windows: ["09:00-12:00", "13:00-18:00"], repeat: "2h" }))).toBe("mon,tue · 09:00-12:00 13:00-18:00 · every 2h");
    expect(scheduleLine(k("a"))).toBe("daily");
    expect(fileName("/home/me/.config/em/routines/x.yml")).toBe("x.yml");
  });
});

import { holdLine } from "../web/src/routineLogic.ts";

describe("a routine on hold", () => {
  test("says until when, in local time, or just that it is on hold", () => {
    const d = new Date(2026, 11, 20, 0, 5);
    expect(holdLine({ until: d.toISOString() })).toBe("on hold until Dec 20, 00:05");
    expect(holdLine({ until: null })).toBe("on hold");
    expect(holdLine({ until: "nonsense" })).toBe("on hold");
  });
});

import { stepLine } from "../web/src/routineLogic.ts";

describe("a run's steps", () => {
  test("each reads as one line: status, how many items, and why it failed", () => {
    expect(stepLine({ id: "scan", status: "done", items: 3 })).toBe("scan: done · 3 items");
    expect(stepLine({ id: "scan", status: "done", items: 1 })).toBe("scan: done · 1 item");
    expect(stepLine({ id: "pick", status: "waiting" })).toBe("pick: waiting");
    expect(stepLine({ id: "work#1/do", status: "failed", error: "exit 2" })).toBe("work#1/do: failed · exit 2");
  });
});

describe("the Inbox button", () => {
  const failed = run({ routine: "a", status: "failed" });
  const runs = [failed, run({ routine: "b", status: "failed" }), run({ routine: "c", status: "done" }), run({ routine: "d", status: "waiting" })];

  test("counts open questions and failed routines, not finished or waiting runs", () => {
    expect(inboxCount(1, runs)).toBe(3);
    expect(inboxCount(0, [run({ status: "done" })])).toBe(0);
  });

  test("names what the number is made of, with singular and plural", () => {
    expect(inboxLabel(1, runs)).toBe("Inbox, 1 routine question waiting, 2 failed routines");
    expect(inboxLabel(0, [failed])).toBe("Inbox, 1 failed routine");
    expect(inboxLabel(2, [])).toBe("Inbox, 2 routine questions waiting");
    expect(inboxLabel(0, [])).toBe("Inbox");
  });

  test("unread PC notifications count in the number and the name", () => {
    expect(inboxCount(1, runs, 0, Date.now(), 4)).toBe(7);
    expect(inboxLabel(0, [], 0, Date.now(), 1)).toBe("Inbox, 1 unread PC notification");
    expect(inboxLabel(0, [], 0, Date.now(), 3)).toBe("Inbox, 3 unread PC notifications");
  });

  test("also counts a run nothing is running and a file em refuses, which no push announces", () => {
    const late = NOW + 31 * 60_000;
    const stuck = run({ routine: "s", status: "running", live: false });
    const working = run({ routine: "w", status: "running", live: true, current: { step: "x", since: "2026-12-07T09:40:00Z" } });
    expect(inboxCount(0, [stuck, working], 1, late)).toBe(2);
    expect(inboxLabel(0, [stuck, working], 2, late)).toBe("Inbox, 1 stuck routine, 2 routine files em refuses");
    expect(inboxCount(0, [stuck], 0, NOW)).toBe(0);
  });
});

test("Run now asks before it runs", () => {
  expect(runLabel(false)).toBe("Run now");
  expect(runLabel(true)).toBe("Run it?");
});

test("a failed run's editor says whether the retry saves first", () => {
  expect(saveRetryLabel(true)).toBe("Save and retry");
  expect(saveRetryLabel(false)).toBe("Close and retry");
});

test("the tab title counts what needs you, and is plain when nothing does", () => {
  expect(tabTitle(3)).toBe("(3) em-pi");
  expect(tabTitle(0)).toBe("em-pi");
});

test("only a live run can be stopped, and the button asks first", () => {
  expect((["running", "waiting"] as const).map((status) => canStop(run({ status })))).toEqual([true, true]);
  expect((["done", "failed", "abandoned"] as const).map((status) => canStop(run({ status })))).toEqual([false, false, false]);
  expect(stopLabel(false)).toBe("Stop run");
  expect(stopLabel(true)).toBe("Stop it?");
});

test("the stop's answer is said in phone words, and an unknown line passes through", () => {
  expect(stopNoteText("jira: stopping run k2")).toBe("Stop sent: em asked the check working on this run to kill its step. This line clears when the run ends; if it stays, em is not answering the stop.");
  expect(stopNoteText("jira: stopped run k2")).toBe("Stopped: em closed the run.");
  expect(stopNoteText("jira: something else")).toBe("jira: something else");
});

test("the next run reads as today, tomorrow or a weekday, and is silent when unknown or far off", () => {
  const now = new Date(2026, 11, 7, 10, 0); // Monday
  const at = (d: number, h: number, m: number) => new Date(2026, 11, d, h, m).toISOString();
  expect(nextLine(at(7, 14, 30), now)).toBe("next run today 14:30");
  expect(nextLine(at(8, 9, 0), now)).toBe("next run tomorrow 09:00");
  expect(nextLine(at(11, 9, 5), now)).toBe("next run Fri 09:05");
  expect(nextLine(at(20, 9, 0), now)).toBeNull();
  expect(nextLine(null, now)).toBeNull();
  expect(nextLine("soon", now)).toBeNull();
});

test("a looping routine's line names its task", () => {
  const r = run({ status: "running", steps: [], task: { index: 3, total: 7, pass: 1, label: "Add filter" } });
  expect(runLine(r, NOW)).toContain("task 3/7: Add filter");
  expect(runLine(run({ task: { index: 1, total: 1, pass: 1, label: "" } }), NOW)).toContain("task 1/1 ·");
});

test("a loop's line says the source, the pass and the limits, or why it is over", () => {
  const at = new Date(2026, 11, 7, 19, 0).toISOString();
  const base = { tasks: null, from: null, max: null, until: null, pass: 0, over: null };
  expect(loopLine({ ...base, from: "em tasks --json", max: 3, until: at, pass: 1 })).toBe("tasks from em tasks --json · pass 2 of 3 · until 19:00");
  expect(loopLine({ ...base, tasks: 4, until: "19:00" })).toBe("4 tasks · pass 1 · until 19:00");
  expect(loopLine({ ...base, tasks: 1, max: 1 })).toBe("1 task · pass 1 of 1");
  expect(loopLine({ ...base, max: 2, pass: 2, over: "2 passes done" })).toBe("loop over: 2 passes done");
  expect(loopLine(null)).toBeNull();
});

test("the plan lists each step with its kind and limits, a loop body indented under it", () => {
  const rows = planRows([
    { id: "scan", kind: "http", what: "GET https://x.test/api", timeout: "30m", retries: 2 },
    { id: "work", kind: "run", what: "omp -p do it", timeout: "45m", on_error: "continue" },
    { id: "each", kind: "each", what: "each of {{ steps.scan.items }}", timeout: "30m", steps: [{ id: "one", kind: "sh", what: "echo hi", timeout: "30m" }] },
    { id: "ask", kind: "gate", what: "", timeout: null },
  ]);
  expect(rows).toEqual([
    "scan · http · 30m · 2 retries: GET https://x.test/api",
    "work · run · 45m · carries on if it fails: omp -p do it",
    "each · each · 30m: each of {{ steps.scan.items }}",
    "↳ one · sh · 30m: echo hi",
    "ask · gate",
  ]);
  expect(planRows(undefined)).toEqual([]);
});

describe("asking an agent to fix a routine after a failed run", () => {
  test("names the failed step and the reason, and is absent when nothing failed", () => {
    const r = run({ status: "failed", steps: [{ id: "a", status: "done" }, { id: "scan", status: "failed", error: "exit 2: no such file" }] });
    expect(fixRequest(r)).toBe('The last run failed at step "scan": exit 2: no such file\nChange the routine so it does not fail like that.');
    expect(fixRequest(run({ status: "done" }))).toBeNull();
    expect(fixRequest(run({ status: "failed", error: "x".repeat(5000) }))!.length).toBeLessThan(1400);
  });
});

describe("routine names typed by a person", () => {
  test("words become a file name, and nothing usable gives an empty one", () => {
    expect(routineSlug("koufu daily tasks")).toBe("koufu-daily-tasks");
    expect(routineSlug("  Nightly  Tests! ")).toBe("nightly-tests");
    expect(routineSlug("ok_name-1")).toBe("ok_name-1");
    expect(routineSlug("???")).toBe("");
    expect(routineSlug("a".repeat(80))).toHaveLength(64);
  });
});

describe("which project a routine is about", () => {
  const k = (project: string | null, cwd: string | null = null) => ({ project, cwd });

  test("the project folder of its file wins, then a folder it names; a templated or relative cwd is no project", () => {
    expect(projectOf(k("/code/shop", "/elsewhere"))).toBe("/code/shop");
    expect(projectOf(k(null, "/code/api"))).toBe("/code/api");
    expect(projectOf(k(null, "~/code/api"))).toBe("~/code/api");
    expect(projectOf(k(null, "{{ env.DIR }}"))).toBeNull();
    expect(projectOf(k(null))).toBeNull();
    expect(projectOf(undefined)).toBeNull();
    expect(projectName("/code/shop/")).toBe("shop");
    expect(projectName("~")).toBe("home");
  });

  test("chips appear only when there is a choice, with no-project last, and a pick narrows the list", () => {
    expect(projectChips([k("/code/shop")])).toEqual([]);
    expect(projectChips([k(null)])).toEqual([]);
    expect(projectChips([k("/code/shop"), k("/code/shop", "/code/shop")])).toEqual([]);
    const chips = projectChips([k("/code/web"), k(null), k("/code/api")]);
    expect(chips.map((c) => c.name)).toEqual(["api", "web", "No project"]);
    expect(chips[2]!.folder).toBe("");
    const rows = [k("/code/web"), k(null), k("/code/api")];
    expect(rows.filter((r) => inProject("/code/api", r))).toEqual([rows[2]!]);
    expect(rows.filter((r) => inProject("", r))).toEqual([rows[1]!]);
    expect(rows.filter((r) => inProject(null, r))).toHaveLength(3);
  });
});

describe("what a running routine is really doing", () => {
  const NOW = Date.parse("2026-12-07T09:12:00Z");
  const current = { step: "fix/implement", since: "2026-12-07T09:08:00Z" };

  test("a lock means it is working, a named command without one means it died, neither means it waits for the next check", () => {
    expect(liveNote(run({ status: "running", live: true, current }), NOW)).toEqual({ tone: "live", text: "Working now on fix/implement · started 4m ago" });
    expect(liveNote(run({ status: "running", live: true }), NOW)!.tone).toBe("live");
    expect(liveNote(run({ status: "running", live: true, current, usualMs: 25 * 60_000 }), NOW)!.text).toBe("Working now on fix/implement · started 4m ago · run started 12m ago, usually takes 25m");
    expect(liveNote(run({ status: "running", live: false, current, usualMs: 25 * 60_000 }), NOW)!.text).not.toContain("usually");
    const dead = liveNote(run({ status: "running", live: false, current }), NOW)!;
    expect(dead.tone).toBe("stuck");
    expect(dead.text).toContain("fix/implement");
    expect(liveNote(run({ status: "running", live: false }), NOW)!.tone).toBe("idle");
  });

  test("a run far past its usual time is marked slow, but only past twice as long and ten minutes over, and only while it moves", () => {
    const live = (usualMs: number, at: number) => liveNote(run({ status: "running", live: true, current, usualMs }), at)!;
    const hour = NOW + 53 * 60_000; // run started 65m ago
    expect(live(25 * 60_000, hour).slow).toBe(true);
    expect(live(25 * 60_000, hour).text).toEndWith("usually takes 25m: well past that");
    expect(live(40 * 60_000, hour).slow).toBeUndefined(); // 65m is not twice 40m
    expect(live(2 * 60_000, NOW - 6 * 60_000).slow).toBeUndefined(); // 6m is over twice 2m but under ten minutes over it
    expect(liveNote(run({ status: "running", live: false, current, usualMs: 25 * 60_000 }), hour)!.slow).toBeUndefined();
  });

  test("a run that has done nothing for a quarter of an hour is not waiting for the next check, it is stuck", () => {
    const late = NOW + 31 * 60_000;
    const stuck = liveNote(run({ status: "running", live: false }), late)!;
    expect(stuck.tone).toBe("stuck");
    expect(stuck.text).toContain("Nothing has run in 43m");
    expect(liveNote(run({ status: "running", live: false, steps: [{ id: "a", status: "done" }] }), late)!.tone).toBe("idle");
  });

  test("a run that is not running says nothing", () => {
    for (const status of ["done", "failed", "waiting", "abandoned"] as const) expect(liveNote(run({ status, live: true, current }), NOW)).toBeNull();
  });
});

describe("asking an agent to fix a file em refused", () => {
  test("carries em's reason, and leaves a blank for a folder only the person knows", () => {
    expect(badFileRequest("step 1: nope")).toBe("em refused this routine file: step 1: nope\nChange it so em accepts it.");
    const cwd = badFileRequest("`cwd: /path/to/your/project` is not a folder on this computer (name a real folder, or leave `cwd` out)");
    expect(cwd.endsWith("\nThe project folder is: ")).toBe(true);
    expect(badFileRequest("x".repeat(3000)).length).toBeLessThan(900);
  });
});

describe("a finished run that did nothing", () => {
  const step = (status: string) => ({ id: status + Math.random(), status });
  test("every step skipped is said; one step that ran, or no steps yet, is not", () => {
    expect(skippedNote(run({ steps: [step("skipped"), step("skipped")] }))).toContain("every step was skipped");
    expect(skippedNote(run({ steps: [step("skipped"), step("done")] }))).toBeNull();
    expect(skippedNote(run({ steps: [] }))).toBeNull();
    expect(skippedNote(run({ status: "running", steps: [step("skipped")] }))).toBeNull();
  });
  test("its line in the card and the History says nothing ran", () => {
    expect(runLine(run({ finished: "2026-12-07T09:00:00Z", steps: [step("skipped")] }), NOW)).toBe("done, nothing ran · 12m ago");
    expect(runLine(run({ finished: "2026-12-07T09:00:00Z", steps: [step("done")] }), NOW)).toBe("done · 12m ago");
  });
});

describe("how long a run took", () => {
  const at = (finished: string) => ({ started: "2026-12-07T09:00:00Z", finished });
  test("seconds, minutes, and hours with leftover minutes; an instant or unfinished run says nothing", () => {
    expect(tookLabel(at("2026-12-07T09:00:40Z"))).toBe("40s");
    expect(tookLabel(at("2026-12-07T09:04:10Z"))).toBe("4m");
    expect(tookLabel(at("2026-12-07T11:05:00Z"))).toBe("2h 5m");
    expect(tookLabel(at("2026-12-07T11:00:00Z"))).toBe("2h");
    expect(tookLabel(at("2026-12-07T09:00:02Z"))).toBe("");
    expect(tookLabel({ started: "2026-12-07T09:00:00Z", finished: null })).toBe("");
  });
  test("the run line carries it before when it ended", () => {
    expect(runLine(run({ started: "2026-12-07T09:00:00Z", finished: "2026-12-07T09:04:00Z", steps: [{ id: "a", status: "done" }] }), NOW)).toBe("done · took 4m · 8m ago");
  });
});

describe("steps that ran and steps that were skipped", () => {
  const steps = [{ id: "scan", status: "done" }, { id: "gap", status: "skipped" }, { id: "fix", status: "skipped" }, { id: "push", status: "failed" }];
  test("skipped steps are named together and the heading counts both", () => {
    expect(stepGroups(steps)).toEqual({ ran: [{ id: "scan", status: "done" }, { id: "push", status: "failed" }], skipped: ["gap", "fix"] });
    expect(stepsCount(steps)).toBe("2, 2 skipped");
    expect(stepsCount([{ id: "scan", status: "done" }])).toBe("1");
    expect(stepsCount([])).toBe("0");
  });
});

describe("a step waiting to be tried again", () => {
  const at = "2026-12-07T09:05:00Z";
  const wait = (error: string) => run({ status: "running", steps: [{ id: "logwork", status: "retry", error, retryAt: at }] });
  test("a rate limit says the agent is limited and when em asks again; another failure names the step", () => {
    const limited = liveNote(wait("rate limited: `omp` exited with 1: 429"), NOW)!;
    expect(limited.tone).toBe("idle");
    expect(limited.text).toContain(`The agent is rate limited: em waits and tries logwork again at ${clockOf(at)}`);
    expect(liveNote(wait("boom"), NOW)!.text).toContain("logwork failed: em waits");
    expect(stepLine({ id: "logwork", status: "retry", error: "rate limited: x", retryAt: at })).toBe(`logwork: rate limited, tries again at ${clockOf(at)}`);
    expect(stepLine({ id: "logwork", status: "retry", error: "boom", retryAt: at })).toBe(`logwork: tries again at ${clockOf(at)} · boom`);
  });
  test("a retry with no time keeps the plain line, and a bad stamp gives no clock", () => {
    expect(stepLine({ id: "a", status: "retry" })).toBe("a: retry");
    expect(clockOf("nope")).toBe("");
  });
});

describe("a run's result line", () => {
  test("CI's word sets the tone, and a build still going is neither good nor bad", () => {
    expect(resultTone("abc1234 feat: x · CI: success")).toBe("ok");
    expect(resultTone("abc1234 feat: x · CI: failure (run 9)")).toBe("bad");
    expect(resultTone("abc1234 · CI: cancelled")).toBe("bad");
    expect(resultTone("abc1234 · CI: in_progress")).toBe("plain");
    expect(resultTone("Nothing new to commit")).toBe("plain");
  });

  test("a finished run shows its own result, an unfinished one the run before's, and a bare one nothing", () => {
    expect(resultNote(run({ result: "ok · CI: success" }))).toEqual({ label: "Last result: ", text: "ok · CI: success", tone: "ok" });
    expect(resultNote(run({ status: "running", previous: { key: "p", finished: null, result: "x · CI: failure" } }))).toEqual({ label: "Previous run's result: ", text: "x · CI: failure", tone: "bad" });
    expect(resultNote(run({ status: "running" }))).toBeNull();
  });
});

describe("links in a result line", () => {
  const remote = "https://github.com/o/r";
  test("the commit at the start and the CI run number become links, and the rest stays text", () => {
    expect(resultParts("1e07b64 · CI: success (run 47853674894); restarted", remote)).toEqual([
      { text: "1e07b64", href: `${remote}/commit/1e07b64` },
      { text: " · CI: success (run " },
      { text: "47853674894", href: `${remote}/actions/runs/47853674894` },
      { text: "); restarted" },
    ]);
  });

  test("on GitLab the commit link uses its /-/ path and a GitHub-style run number is left as text", () => {
    const lab = "https://gitlab.vinova.sg/g/p/r";
    expect(resultParts("1e07b64 · CI: success (run 12)", lab)).toEqual([
      { text: "1e07b64", href: `${lab}/-/commit/1e07b64` },
      { text: " · CI: success (run 12)" },
    ]);
  });

  test("prose is never read as a commit, a run number alone is not a hash, and with no remote nothing is linked", () => {
    expect(resultParts("Nothing new to commit: deadbeef was pushed", remote)).toEqual([{ text: "Nothing new to commit: deadbeef was pushed" }]);
    expect(resultParts("47853674894 files", remote)[0]).toEqual({ text: "47853674894", href: `${remote}/commit/47853674894` });
    expect(resultParts("abc1234 · CI: success", null)).toEqual([{ text: "abc1234 · CI: success" }]);
    expect(namesLinks("Nothing new")).toBe(false);
    expect(namesLinks("abc1234 x")).toBe(true);
  });
});

describe("sorting routines by urgency", () => {
  test("failed, stuck and waiting come first, then live running, then finished, newest first in each group", () => {
    const stuck = run({ routine: "stuck", status: "running", live: false, current: { step: "work", since: "2026-12-07T08:00:00Z" }, started: "2026-12-07T08:00:00Z" });
    const doneNew = run({ routine: "done-new", status: "done", started: "2026-12-07T09:10:00Z" });
    const doneOld = run({ routine: "done-old", status: "abandoned", started: "2026-12-07T08:30:00Z" });
    const failedOld = run({ routine: "failed-old", status: "failed", started: "2026-12-07T07:00:00Z" });
    const waiting = run({ routine: "waiting", status: "waiting", started: "2026-12-07T09:05:00Z" });
    const live = run({ routine: "live", status: "running", live: true, current: { step: "work", since: "2026-12-07T09:08:00Z" }, started: "2026-12-07T09:08:00Z" });
    const input = [doneNew, failedOld, live, doneOld, stuck, waiting];
    expect(sortRuns(input, NOW).map((r) => r.routine)).toEqual(["waiting", "stuck", "failed-old", "live", "done-new", "done-old"]);
    expect(input[0]!.routine).toBe("done-new"); // does not mutate input
    expect([runCardTone(failedOld, NOW), runCardTone(stuck, NOW), runCardTone(waiting, NOW), runCardTone(live, NOW), runCardTone(doneNew, NOW)]).toEqual(["failed", "failed", "attention", "", ""]);
  });

  test("project chip picks validate against current chips (including empty No-project folder) and count waiting items per project", () => {
    const known = [
      { name: "a", project: "/work/em-pi" },
      { name: "b", project: "/work/koufu" },
      { name: "c", project: null, cwd: null },
    ];
    const chips = projectChips(known);
    expect(validProjectPick(INBOX_ALL, chips)).toBeNull();
    expect(validProjectPick("", chips)).toBe("");
    expect(validProjectPick("/work/em-pi", chips)).toBe("/work/em-pi");
    expect(validProjectPick("/work/gone", chips)).toBeNull();

    const gates = [{ routine: "a" }, { routine: "c" }];
    const runs = [
      run({ routine: "a", status: "failed" }),
      run({ routine: "b", status: "done" }),
      run({ routine: "c", status: "running", live: false, current: { step: "s", since: "2026-12-07T08:00:00Z" } }),
    ];
    expect(projectAttention(null, gates, runs, known, NOW)).toBe(4);
    expect(projectAttention("/work/em-pi", gates, runs, known, NOW)).toBe(2);
    expect(projectAttention("/work/koufu", gates, runs, known, NOW)).toBe(0);
    expect(projectAttention("", gates, runs, known, NOW)).toBe(2);
  });
});

import { optionsSummary } from "../web/src/routineLogic.ts";
describe("optionsSummary", () => {
  const opt = (label: string, value: string, def = value) => ({ key: label, label, choices: [value, def], default: def, value });
  test("names only what differs from the defaults, so the closed line says what the next step will use", () => {
    expect(optionsSummary([opt("Agent", "omp"), opt("Model (omp)", "sonnet-5-5")])).toBe("Options (2) · all default");
    expect(optionsSummary([opt("Agent", "claude", "omp"), opt("Model (omp)", "sonnet-5-5"), opt("Model (claude)", "opus", "sonnet")])).toBe("Options · Agent claude · Model (claude) opus");
  });
});

import { breakNote, nextOpen, openNow } from "../web/src/routineLogic.ts";
describe("a run on a schedule break", () => {
  const S = { days: [], windows: ["21:00-23:59", "00:00-06:00"] };
  const open = run({ status: "running", live: false, steps: [{ id: "implement", status: "done" }] });
  test("outside its windows it names the next opening instead of a bland idle note", () => {
    const morning = new Date(2026, 11, 7, 8, 36).getTime(); // Mon 08:36, past the 06:00 end
    expect(openNow(S, new Date(morning))).toBe(false);
    expect(breakNote(open, S, morning)).toBe("On a break, outside its time windows: it continues today 21:00.");
    expect(liveNote(open, morning, S)!.text).toBe("On a break, outside its time windows: it continues today 21:00. Nothing to do until then; Stop run ends it.");
    expect(nextOpen(S, new Date(new Date(2026, 11, 7, 6, 13).getTime()))).toEqual(new Date(2026, 11, 7, 21, 0));
  });
  test("inside a window (end minute excluded) it stays the ordinary idle note", () => {
    expect(openNow(S, new Date(2026, 11, 7, 22, 0))).toBe(true);
    expect(openNow(S, new Date(2026, 11, 7, 5, 59))).toBe(true);
    expect(openNow(S, new Date(2026, 11, 7, 6, 0))).toBe(false);
    expect(breakNote(open, S, new Date(2026, 11, 7, 22, 0).getTime())).toBeNull();
    expect(liveNote(open, new Date(2026, 11, 7, 22, 0).getTime(), S)!.text).toContain("next check");
    expect(liveNote(open, new Date(2026, 11, 7, 8, 36).getTime())!.text).toContain("next check"); // no schedule known
  });
  test("days narrow the opening: a weekday routine found on Sunday names Monday", () => {
    const S2 = { days: ["mon", "tue"], windows: ["09:00-12:00"] };
    const sun = new Date(2026, 11, 6, 20, 0); // Sunday Dec 6 2026
    expect(openNow(S2, sun)).toBe(false);
    expect(nextOpen(S2, sun)).toEqual(new Date(2026, 11, 7, 9, 0));
    expect(breakNote(open, S2, sun.getTime())).toContain("tomorrow 09:00");
  });
  test("it yields to a run that is moving, blocked on a command, awaiting a retry, or finished", () => {
    const morning = new Date(2026, 11, 7, 8, 36).getTime();
    expect(breakNote(run({ status: "running", live: true }), S, morning)).toBeNull();
    expect(breakNote(run({ status: "running", live: false, current: { step: "implement", since: "2026-12-07T00:30:00Z" } }), S, morning)).toBeNull();
    expect(breakNote(run({ status: "running", live: false, steps: [{ id: "report", status: "retry", retryAt: "2026-12-07T01:00:00Z" }] }), S, morning)).toBeNull();
    expect(breakNote(run({ status: "done" }), S, morning)).toBeNull();
    expect(breakNote(open, { days: [], windows: [] }, morning)).toBeNull(); // no windows: always open
  });
});
