import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AutopilotLog, AutopilotStore } from "../autopilot.ts";
import { handleAutopilot } from "../autopilot-routes.ts";
import { DO_THE_BEST, decide, isActive, type AutopilotSettings, type Question } from "../autopilot-rules.ts";
import { AutopilotWatch, HOURLY_CAP } from "../autopilot-watch.ts";

process.env.EM_ROUTINE_TICK = "true"; // answering a gate asks the engine to tick; here that is a no-op command

const NOW = 1_800_000_000_000;
const ON: AutopilotSettings = { until: NOW + 3600_000, commit: true, choices: true, skip: [], wait: 0 };
const q = (over: Partial<Question> = {}): Question => ({ title: "Which colour?", options: [{ id: "o1", label: "Red" }, { id: "o2", label: "Blue (Recommended)" }, { id: "other", label: "Something else (I will type it)" }], multi: false, min: 1, ...over });

describe("what autopilot answers", () => {
  test("takes the one recommended option, without its tag in the log", () => {
    expect(decide(q(), ON)).toMatchObject({ kind: "choose", ids: ["o2"], labels: ["Blue"] });
  });

  test("leaves a question with no recommended option, or two of them, for a person", () => {
    expect(decide(q({ options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] }), ON).kind).toBe("leave");
    expect(decide(q({ options: [{ id: "a", label: "A (Recommended)" }, { id: "b", label: "B (Recommended)" }] }), ON).kind).toBe("leave");
  });

  test("a multi-choice takes every recommended option, if that meets the minimum", () => {
    const multi = q({ multi: true, min: 2, options: [{ id: "a", label: "A (Recommended)" }, { id: "b", label: "B (recommended)" }, { id: "c", label: "C" }] });
    expect(decide(multi, ON)).toMatchObject({ kind: "choose", ids: ["a", "b"] });
    expect(decide({ ...multi, min: 3 }, ON).kind).toBe("leave");
  });

  test("a commit-and-push is approved even with nothing recommended, but only with that switch on", () => {
    const commit = q({ title: "em-pi feature ready: commit and push?", options: [{ id: "approve", label: "Approve" }, { id: "deny", label: "Deny" }] });
    expect(decide(commit, ON)).toMatchObject({ kind: "choose", ids: ["approve"] });
    expect(decide(commit, { ...ON, commit: false }).kind).toBe("leave");
    expect(decide({ ...commit, title: "Deploy to production?" }, ON).kind).toBe("leave");
  });

  test("a typed question gets 'do the best', unless it cannot take it or the switch is off", () => {
    const typed = q({ options: [], typed: { max: 2000 }, min: 1 });
    expect(decide(typed, ON)).toEqual({ kind: "text", text: DO_THE_BEST, why: expect.any(String) });
    expect(decide({ ...typed, typed: { max: 20 } }, ON).kind).toBe("leave");
    expect(decide(typed, { ...ON, choices: false }).kind).toBe("leave");
  });

  test("never approves a command the guard refused, nor a bare Ok", () => {
    const allow = q({ title: "Allow this command?", options: [{ id: "approve", label: "Approve (Recommended)" }, { id: "deny", label: "Deny" }] });
    expect(decide(allow, ON).kind).toBe("leave");
    expect(decide(q({ title: "Run failed: allow this command? commit and push", options: [{ id: "approve", label: "Approve" }] }), ON).kind).toBe("leave");
    expect(decide(q({ options: [{ id: "ok", label: "Ok" }] }), ON).kind).toBe("leave");
  });

  test("it is on only until the time it was given, and only if it may answer something", () => {
    expect(isActive(ON, NOW)).toBe(true);
    expect(isActive(ON, NOW + 3600_001)).toBe(false);
    expect(isActive({ ...ON, commit: false, choices: false }, NOW)).toBe(false);
    expect(isActive({ ...ON, until: null }, NOW)).toBe(false);
  });
});

const dir = () => mkdtempSync(join(tmpdir(), "ap-"));
const gate = (id: string, over: Record<string, unknown> = {}) => ({ v: 1, id, routine: "r", run: "k", step: "s", title: "Which colour?", body: "", options: [{ id: "o1", label: "Red" }, { id: "o2", label: "Blue (Recommended)" }], multi: false, min: 1, created: new Date(NOW).toISOString(), expires: null, status: "open", answer: null, ...over });

describe("the watch", () => {
  const setup = (settings: Partial<AutopilotSettings> = {}) => {
    const d = dir();
    const gates = join(d, "gates");
    mkdirSync(gates);
    const store = new AutopilotStore(join(d, "autopilot.json"));
    store.set({ minutes: 60, wait: 0, ...settings }, Date.now());
    const log = new AutopilotLog(join(d, "log.jsonl"));
    const put = (id: string, over?: Record<string, unknown>) => writeFileSync(join(gates, `${id}.json`), JSON.stringify(gate(id, over)));
    const read = (id: string) => JSON.parse(readFileSync(join(gates, `${id}.json`), "utf8")) as { status: string; answer: { selected: string[]; text?: string; by: string } | null };
    return { watch: new AutopilotWatch(store, log, () => gates), store, log, put, read };
  };

  test("answers the recommended option, as autopilot, and logs it once", async () => {
    const { watch, log, put, read } = setup();
    put("g1");
    await watch.check();
    await watch.check();
    expect(read("g1")).toMatchObject({ status: "answered", answer: { selected: ["o2"], by: "autopilot" } });
    expect(log.recent()).toMatchObject([{ source: "routine", id: "g1", action: "answered", answer: "Blue" }]);
  });

  test("types 'do the best' into a text question", async () => {
    const { watch, put, read } = setup();
    put("t1", { options: [], input: "text", max: 2000, min: 1 });
    await watch.check();
    expect(read("t1").answer?.text).toBe(DO_THE_BEST);
  });

  test("leaves what needs a person open and says so once", async () => {
    const { watch, log, put, read } = setup();
    put("n1", { options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] });
    await watch.check();
    await watch.check();
    expect(read("n1").status).toBe("open");
    expect(log.recent()).toMatchObject([{ id: "n1", action: "left", why: expect.stringContaining("recommended") }]);
  });

  test("does nothing while off or after it ended, and picks up what waited once on", async () => {
    const { watch, store, put, read } = setup();
    put("w1");
    store.set({ minutes: 0 });
    await watch.check();
    expect(read("w1").status).toBe("open");
    store.set({ minutes: 60 });
    await watch.check();
    expect(read("w1").status).toBe("answered");
  });

  test("never answers a routine it was told to leave to you, and says why once", async () => {
    const { watch, log, put, read } = setup({ skip: ["r"] });
    put("s1");
    put("s2", { routine: "other" });
    await watch.check();
    await watch.check();
    expect(read("s1").status).toBe("open");
    expect(read("s2").status).toBe("answered");
    expect(log.recent().filter((e) => e.id === "s1")).toMatchObject([{ action: "left", why: "you told autopilot to leave r to you" }]);
  });

  test("a gate already past its expiry is not answered", async () => {
    const { watch, put, read } = setup();
    put("x1", { expires: new Date(Date.now() - 1000).toISOString() });
    await watch.check();
    expect(read("x1").status).toBe("open");
  });
});

describe("/api/autopilot", () => {
  const mk = () => ({ store: new AutopilotStore(join(dir(), "a.json")), log: new AutopilotLog(join(dir(), "l.jsonl")) });
  const call = (store: AutopilotStore, log: AutopilotLog, body?: unknown, headers: Record<string, string> = { authorization: "Bearer tok" }) => {
    const url = new URL("http://x/api/autopilot");
    return handleAutopilot(new Request(url.href, body === undefined ? { headers } : { method: "POST", headers, body: JSON.stringify(body) }), url, "tok", store, log);
  };

  test("keeps the list of routines to leave alone, and refuses a list that is not names", async () => {
    const { store, log } = mk();
    const set = async (skip: unknown) => call(store, log, { skip });
    expect(((await (await set(["a", "b"]))!.json()) as { settings: { skip: string[] } }).settings.skip).toEqual(["a", "b"]);
    expect((await set("a"))!.status).toBe(400);
    expect((await set([1]))!.status).toBe(400);
    expect((await set([""]))!.status).toBe(400);
    expect(store.get().skip).toEqual(["a", "b"]);
    expect(((await (await call(store, log, { commit: false }))!.json()) as { settings: { skip: string[] } }).settings.skip).toEqual(["a", "b"]);
  });

  test("turns on for a set time, changes the switches, and turns off", async () => {
    const { store, log } = mk();
    const on = (await (await call(store, log, { minutes: 240 }))!.json()) as { active: boolean; settings: { until: number } };
    expect(on.active).toBe(true);
    expect(on.settings.until - Date.now()).toBeGreaterThan(239 * 60_000);
    expect(((await (await call(store, log, { commit: false }))!.json()) as { settings: { commit: boolean; until: number } }).settings).toMatchObject({ commit: false, until: on.settings.until });
    expect(((await (await call(store, log, { minutes: 0 }))!.json()) as { active: boolean }).active).toBe(false);
  });

  test("refuses an odd length or switch, and needs the token", async () => {
    const { store, log } = mk();
    expect((await call(store, log, { minutes: 5 }))!.status).toBe(400);
    expect((await call(store, log, { commit: "yes" }))!.status).toBe(400);
    expect((await call(store, log, { minutes: 60 }, {}))!.status).toBe(401);
    expect((await call(store, log, undefined, {}))!.status).toBe(401);
  });
});

describe("telling you it ended", () => {
  const rig = () => {
    const d = dir();
    const gates = join(d, "gates");
    mkdirSync(gates);
    const store = new AutopilotStore(join(d, "a.json"));
    store.set({ wait: 0 });
    const log = new AutopilotLog(join(d, "l.jsonl"));
    const sent: { title: string; body: string; view?: string }[] = [];
    let now = Date.now();
    const watch = new AutopilotWatch(store, log, () => gates, () => now, async () => {}, async (p) => (sent.push(p), 1));
    return { store, log, sent, watch, gates, tick: (ms: number) => void (now += ms), at: () => now };
  };

  test("says what it answered and left once it is turned off, and only once", async () => {
    const { store, log, sent, watch, gates, tick, at } = rig();
    store.set({ minutes: 60 }, at());
    writeFileSync(join(gates, "g1.json"), JSON.stringify(gate("g1")));
    writeFileSync(join(gates, "g2.json"), JSON.stringify(gate("g2", { options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] })));
    await watch.check();
    expect(sent).toEqual([]);
    expect(log.recent().map((e) => e.action).sort()).toEqual(["answered", "left"]);
    store.set({ minutes: 0 }, at());
    await watch.check();
    await watch.check();
    expect(sent).toMatchObject([{ title: "Autopilot ended", body: "Answered 1, left 1 for you in the Inbox.", view: "inbox" }]);
    tick(1000);
  });

  test("says it too when the time simply runs out, and says nothing needed answering when that is so", async () => {
    const { store, sent, watch, tick, at } = rig();
    store.set({ minutes: 60 }, at());
    await watch.check();
    tick(61 * 60_000);
    await watch.check();
    expect(sent).toMatchObject([{ body: "Nothing needed an answer." }]);
  });

  test("extending keeps counting from the first start; a server that was never on says nothing", async () => {
    const { store, sent, watch, tick, at } = rig();
    await watch.check();
    expect(sent).toEqual([]);
    store.set({ minutes: 60 }, at());
    const first = store.get().since;
    tick(30 * 60_000);
    store.set({ minutes: 240 }, at());
    expect(store.get().since).toBe(first!);
  });
});

describe("the hourly cap", () => {
  test("switches itself off, and says so, when it has answered more than a helper plausibly would", async () => {
    const d = dir();
    const store = new AutopilotStore(join(d, "a.json"));
    const sent: { title: string; body: string }[] = [];
    let now = Date.now();
    const watch = new AutopilotWatch(store, new AutopilotLog(join(d, "l.jsonl")), () => join(d, "none"), () => now, async () => {}, async (p) => (sent.push(p), 1));
    store.set({ minutes: 60 }, now);
    for (let i = 0; i < HOURLY_CAP - 1; i++) watch.note({ source: "routine", id: `g${i}`, title: "t", action: "answered", answer: "Ok", why: "w" });
    await watch.check();
    expect(isActive(store.get(), now)).toBe(true);
    watch.note({ source: "routine", id: "last", title: "t", action: "answered", answer: "Ok", why: "w" });
    await watch.check();
    expect(isActive(store.get(), now)).toBe(false);
    expect(sent).toMatchObject([{ title: "Autopilot stopped itself" }]);
    await watch.check();
    expect(sent).toHaveLength(1);
  });

  test("answers older than an hour do not count", async () => {
    const d = dir();
    const store = new AutopilotStore(join(d, "a.json"));
    let now = Date.now();
    const watch = new AutopilotWatch(store, new AutopilotLog(join(d, "l.jsonl")), () => join(d, "none"), () => now, async () => {});
    store.set({ minutes: 720 }, now);
    for (let i = 0; i < HOURLY_CAP; i++) watch.note({ source: "routine", id: `g${i}`, title: "t", action: "answered", answer: "Ok", why: "w" });
    now += 3_700_000;
    await watch.check();
    expect(isActive(store.get(), now)).toBe(true);
  });
});
