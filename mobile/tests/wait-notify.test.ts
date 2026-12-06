import { describe, expect, test } from "bun:test";
import { DEDUPE_MS, IdleTracker, Notifier, WaitTracker, buildPayload, buildWaitPayload } from "../notify.ts";

describe("waiting-for-you detection", () => {
  test("fires once after the question has stayed on screen for the settle time", () => {
    const w = new WaitTracker(6_000);
    w.observe("%1", "a", false, 0);
    expect(w.observe("%1", "q", true, 1_000)).toBe(false); // screen just changed
    expect(w.observe("%1", "q", true, 6_999)).toBe(false);
    expect(w.observe("%1", "q", true, 7_000)).toBe(true);
    expect(w.observe("%1", "q", true, 60_000)).toBe(false); // same stretch
  });

  test("a question in output that keeps changing never fires", () => {
    const w = new WaitTracker(6_000);
    w.observe("%1", "a", false, 0);
    for (let t = 1_000; t < 60_000; t += 3_000) expect(w.observe("%1", `q${t}`, true, t)).toBe(false);
  });

  test("answering ends the stretch, so the next question fires again", () => {
    const w = new WaitTracker(6_000);
    w.observe("%1", "a", false, 0);
    w.observe("%1", "q", true, 1_000);
    expect(w.observe("%1", "q", true, 8_000)).toBe(true);
    w.observe("%1", "b", false, 9_000);
    w.observe("%1", "q2", true, 10_000);
    expect(w.observe("%1", "q2", true, 17_000)).toBe(true);
  });

  test("a question already showing when watching starts is not announced", () => {
    const w = new WaitTracker(6_000);
    expect(w.observe("%1", "q", true, 0)).toBe(false);
    expect(w.observe("%1", "q", true, 30_000)).toBe(false);
    w.observe("%1", "b", false, 31_000);
    w.observe("%1", "q2", true, 32_000);
    expect(w.observe("%1", "q2", true, 39_000)).toBe(true);
  });

  test("panes are tracked separately and forgotten when gone", () => {
    const w = new WaitTracker(6_000);
    w.observe("%1", "a", false, 0);
    w.observe("%2", "a", false, 0);
    w.observe("%1", "q", true, 1_000);
    expect(w.observe("%2", "q", true, 1_000)).toBe(false);
    expect(w.observe("%1", "q", true, 7_000)).toBe(true);
    w.forgetExcept(new Set(["%2"]));
    expect(w.observe("%1", "q", true, 8_000)).toBe(false); // new first sight: not news
  });
});

describe("needs-you notifications", () => {
  const ev = { paneId: "%1", agent: "omp", project: "em", question: "Do you want to proceed? (y/n)" };

  test("payload names the pane and shares the finish tag so the phone replaces the older one", () => {
    const p = buildWaitPayload({ ...ev, question: "x".repeat(500) });
    expect(p.title).toBe("omp needs you · em");
    expect(p.body.length).toBe(140);
    expect(p.tag).toBe(buildPayload({ paneId: "%1", agent: "omp", project: "em", summary: "", source: "hook" }).tag);
    expect(buildWaitPayload({ ...ev, question: "" }).body).toBe("(waiting for input)");
  });

  test("a repeat inside the window is dropped; other panes are not", async () => {
    let t = 1000;
    const n = new Notifier(async () => 1, () => {}, () => t);
    expect((await n.needsYou(ev)).deduped).toBe(false);
    t += DEDUPE_MS - 1;
    expect((await n.needsYou(ev)).deduped).toBe(true);
    expect((await n.needsYou({ ...ev, paneId: "%2" })).deduped).toBe(false);
    t += 2;
    expect((await n.needsYou(ev)).deduped).toBe(false);
  });

  test("a finish right after a question is still announced (its own dedupe key)", async () => {
    const n = new Notifier(async () => 1);
    await n.needsYou(ev);
    expect((await n.finish({ paneId: "%1", agent: "omp", project: "em", summary: "ok", source: "hook" })).deduped).toBe(false);
  });

  test("the question covers the pane so its quiet period is not also reported as idle", async () => {
    const idle = new IdleTracker(10_000, 20_000);
    const n = new Notifier(async () => 1, (id) => idle.cover(id));
    idle.observe("%1", "a", 0);
    idle.observe("%1", "b", 1_000);
    idle.observe("%1", "c", 15_000);
    await n.needsYou(ev);
    expect(idle.observe("%1", "c", 40_000)).toBe(false);
  });
});

describe("WaitTracker with a shorter wait for approvals", () => {
  test("a dialog seen on two polls 1.2 s apart is announced; a free-text question still needs the full wait", () => {
    const w = new WaitTracker(6_000);
    w.observe("%1", "busy", false, 0); // watching began before the dialog came
    expect(w.observe("%1", "dialog", true, 500, 1_200)).toBe(false);
    expect(w.observe("%1", "dialog", true, 1_500, 1_200)).toBe(false);
    expect(w.observe("%1", "dialog", true, 1_800, 1_200)).toBe(true);
    expect(w.observe("%1", "dialog", true, 9_000, 1_200)).toBe(false); // once per stretch
    const v = new WaitTracker(6_000);
    v.observe("%2", "busy", false, 0);
    v.observe("%2", "screen", true, 500);
    expect(v.observe("%2", "screen", true, 2_000)).toBe(false);
    expect(v.observe("%2", "screen", true, 6_600)).toBe(true);
  });
  test("a dialog that changes under the poll restarts the wait", () => {
    const w = new WaitTracker(6_000);
    w.observe("%1", "busy", false, 0);
    w.observe("%1", "a", true, 100, 1_200);
    expect(w.observe("%1", "b", true, 1_100, 1_200)).toBe(false);
    expect(w.observe("%1", "b", true, 2_000, 1_200)).toBe(false);
    expect(w.observe("%1", "b", true, 2_400, 1_200)).toBe(true);
  });
});
