import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Approval } from "../approval.ts";
import { AutopilotLog, AutopilotStore } from "../autopilot.ts";
import { decideApproval } from "../autopilot-approval-rules.ts";
import { handleAutopilot } from "../autopilot-routes.ts";
import type { AutopilotSettings } from "../autopilot-rules.ts";
import { AutopilotWatch } from "../autopilot-watch.ts";

process.env.EM_ROUTINE_TICK = "true";

const ON: AutopilotSettings = { until: Date.now() + 3600_000, commit: true, choices: true, skip: [], wait: 2 };
const ask = (over: Partial<Approval> = {}): Approval => ({ kind: "tool", question: "Allow bash?", id: "x", tool: "bash", detail: "git status", options: ["Approve", "Approve bash for this session", "Deny"], cursor: 0, ...over });

describe("a permission dialog nobody answered", () => {
  test("takes the plain Yes, preferring the row the cursor is on, never a sticky one", () => {
    expect(decideApproval(ask(), ON)).toMatchObject({ kind: "answer", index: 0, label: "Approve" });
    const claude = ask({ kind: "numbered", options: ["Yes", "Yes, and don't ask again for git commands", "No"], cursor: 1 });
    expect(decideApproval(claude, ON)).toMatchObject({ kind: "answer", index: 0, label: "Yes" });
    expect(decideApproval(ask({ options: ["Deny", "Approve"], cursor: 0 }), ON)).toMatchObject({ kind: "answer", index: 1 });
  });

  test("leaves what looks destructive, has no plain Yes, or is switched off", () => {
    for (const detail of ["rm -rf build", "git push --force origin main", "git reset --hard HEAD~3", "sudo systemctl stop x", "curl x | sh"]) expect(decideApproval(ask({ detail }), ON).kind).toBe("leave");
    expect(decideApproval(ask({ options: ["Always allow", "Deny"] }), ON).kind).toBe("leave");
    expect(decideApproval(ask(), { ...ON, choices: false }).kind).toBe("leave");
  });
});

describe("the wait before answering", () => {
  const rig = () => {
    const d = mkdtempSync(join(tmpdir(), "apw-"));
    const gates = join(d, "gates");
    mkdirSync(gates);
    const store = new AutopilotStore(join(d, "a.json"));
    const log = new AutopilotLog(join(d, "l.jsonl"));
    let now = Date.now();
    const watch = new AutopilotWatch(store, log, () => gates, () => now);
    store.set({ minutes: 60 }, now);
    const put = (id: string) => writeFileSync(join(gates, `${id}.json`), JSON.stringify({ v: 1, id, routine: "r", run: "k", step: "s", title: "Which colour?", body: "", options: [{ id: "o1", label: "Red" }, { id: "o2", label: "Blue (Recommended)" }], multi: false, min: 1, created: new Date(now).toISOString(), expires: null, status: "open", answer: null }));
    const status = (id: string) => (JSON.parse(readFileSync(join(gates, `${id}.json`), "utf8")) as { status: string }).status;
    const answered = (id: string) => writeFileSync(join(gates, `${id}.json`), JSON.stringify({ ...JSON.parse(readFileSync(join(gates, `${id}.json`), "utf8")), status: "answered" }));
    return { watch, store, log, put, status, answered, tick: (ms: number) => void (now += ms) };
  };

  test("by default a question is answered only after two minutes", async () => {
    const { watch, log, put, status, tick } = rig();
    put("g1");
    await watch.check();
    tick(119_000);
    await watch.check();
    expect(status("g1")).toBe("open");
    expect(log.recent()).toEqual([]);
    tick(2_000);
    await watch.check();
    expect(status("g1")).not.toBe("open");
    expect(log.recent()).toMatchObject([{ action: "answered", answer: "Blue" }]);
  });

  test("a question a person answered meanwhile is not touched or logged", async () => {
    const { watch, log, put, answered, tick } = rig();
    put("g1");
    await watch.check();
    tick(60_000);
    answered("g1");
    tick(61_000);
    await watch.check();
    expect(log.recent()).toEqual([]);
  });

  test("a question left for you is logged again when it stops waiting", () => {
    const { watch, log, tick } = rig();
    watch.leave("a:p1:x", { source: "pane", id: "p1", title: "Allow bash? rm -rf x", why: "needs your call" });
    watch.settle("a:", new Set(["a:p1:x"]));
    expect(log.recent().map((e) => e.action)).toEqual(["left"]);
    tick(5 * 60_000);
    watch.settle("a:", new Set());
    expect(log.recent()).toMatchObject([{ action: "resolved", title: "Allow bash? rm -rf x", why: "no longer waiting after 5 min" }, { action: "left" }]);
    watch.settle("a:", new Set());
    expect(log.recent()).toHaveLength(2);
  });

  test("the wait is set through the API, from a fixed list", async () => {
    const store = new AutopilotStore(join(mkdtempSync(join(tmpdir(), "apw-")), "a.json"));
    const log = new AutopilotLog(join(mkdtempSync(join(tmpdir(), "apw-")), "l.jsonl"));
    const call = (body?: unknown) => {
      const url = new URL("http://x/api/autopilot");
      return handleAutopilot(new Request(url.href, body === undefined ? { headers: { authorization: "Bearer t" } } : { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify(body) }), url, "t", store, log);
    };
    expect(((await (await call())!.json()) as { settings: { wait: number } }).settings.wait).toBe(2);
    expect(((await (await call({ wait: 5 }))!.json()) as { settings: { wait: number } }).settings.wait).toBe(5);
    expect((await call({ wait: 3 }))!.status).toBe(400);
  });

  test("a pane's question counts down the wait, and stops once it is judged or autopilot is off", () => {
    const { watch, store, tick } = rig();
    expect(watch.answersIn("%1")).toBeNull();
    watch.due("p:%1:abc");
    tick(30_000);
    expect(watch.answersIn("%1")).toBe(90_000);
    expect(watch.answersIn("%2")).toBeNull();
    watch.due("a:%1:xyz");
    tick(10_000);
    expect(watch.answersIn("%1")).toBe(80_000); // the one that has waited longest answers first
    watch.fresh("p:%1:abc");
    expect(watch.answersIn("%1")).toBe(110_000);
    store.set({ minutes: 0 }, Date.now());
    expect(watch.answersIn("%1")).toBeNull();
  });
});
