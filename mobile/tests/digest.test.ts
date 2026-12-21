import { describe, expect, test } from "bun:test";
import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { budgetPayload, digestDue, digestPayload, parseDigestInput, routineBudgetPayload, routinesLine, routinesOverBudget, type DigestSettings } from "../digest.ts";
import { Digest } from "../digest-service.ts";
import { handleDigest } from "../digest-routes.ts";
import { parsePrefs, wants } from "../push-prefs.ts";
import type { PushPayload } from "../push.ts";
import type { AgentTotal } from "../stats-summary.ts";

const total = (over: Partial<AgentTotal>): AgentTotal => ({ source: "omp", available: true, requests: 3, cost: 1.5, tokens: 2_500_000, asOf: 1, ...over });
// 2026-12-04 10:00 UTC is 18:00 in Singapore and still the 4th; 17:59 there is one minute earlier.
const AT_18 = Date.parse("2026-12-04T10:00:00Z");
const settings = (over: Partial<DigestSettings> = {}): DigestSettings => ({ enabled: true, time: "18:00", tz: "Asia/Singapore", lastSent: null, budget: null, budgetDay: null, routineBudget: null, routineWarned: {}, ...over });

describe("digestDue", () => {
  test("goes out at the time in the chosen zone, once a day", () => {
    expect(digestDue(settings(), AT_18 - 60_000)).toBe(false);
    expect(digestDue(settings(), AT_18)).toBe(true);
    expect(digestDue(settings({ lastSent: "2026-12-04" }), AT_18 + 3_600_000)).toBe(false);
    expect(digestDue(settings({ lastSent: "2026-12-03" }), AT_18)).toBe(true);
    expect(digestDue(settings({ enabled: false }), AT_18)).toBe(false);
  });
  test("the day is the day in the chosen zone, not the server's", () => {
    // 20:30 UTC on the 4th is already 04:30 on the 5th in Singapore: before 18:00, and a new day
    expect(digestDue(settings({ lastSent: "2026-12-04" }), Date.parse("2026-12-04T20:30:00Z"))).toBe(false);
    expect(digestDue(settings({ lastSent: "2026-12-04" }), Date.parse("2026-12-05T10:00:00Z"))).toBe(true);
  });
});

describe("parseDigestInput", () => {
  test("takes a time and a real zone, nothing else", () => {
    expect(parseDigestInput({ enabled: true, time: "07:05", tz: "UTC" })).toEqual({ enabled: true, time: "07:05", tz: "UTC", budget: null });
    expect(parseDigestInput({ enabled: true, time: "07:05", tz: "UTC", budget: 49.999 })!.budget).toBe(50);
    for (const budget of [0, -5, "50", NaN, 1e9]) expect(parseDigestInput({ enabled: true, time: "07:05", tz: "UTC", budget })).toBeNull();
    for (const bad of [null, {}, { enabled: "yes", time: "07:05", tz: "UTC" }, { enabled: true, time: "7:05", tz: "UTC" }, { enabled: true, time: "24:00", tz: "UTC" }, { enabled: true, time: "07:05", tz: "Mars/Base" }]) expect(parseDigestInput(bad)).toBeNull();
  });
});

describe("the per-routine budget", () => {
  const on = (over: Partial<DigestSettings> = {}) => settings({ routineBudget: 20, ...over });
  const rows = [{ routine: "a", cost: 25 }, { routine: "b", cost: 19.99 }, { routine: "c", cost: 40 }];
  test("names the routines at or over the limit, dearest first; none when no limit is set", () => {
    expect(routinesOverBudget(on(), rows, AT_18).map((r) => r.routine)).toEqual(["c", "a"]);
    expect(routinesOverBudget(settings(), rows, AT_18)).toEqual([]);
  });
  test("a routine already warned about today is left out, and warned again on the next day", () => {
    const warned = on({ routineWarned: { c: "2026-12-04" } });
    expect(routinesOverBudget(warned, rows, AT_18).map((r) => r.routine)).toEqual(["a"]);
    expect(routinesOverBudget(warned, rows, AT_18 + 86_400_000).map((r) => r.routine)).toEqual(["c", "a"]);
  });
  test("the warning names the routine and opens the Inbox", () => {
    const p = routineBudgetPayload({ routine: "a", cost: 25 }, 20);
    expect([p.title, p.kind, p.view, p.tag]).toEqual(["a has spent $25.00 today", "budget", "inbox", "budget-a"]);
  });
  test("the service warns once per routine per day, and afresh when the limit changes", async () => {
    const sent: PushPayload[] = [];
    let now = AT_18 - 3_600_000;
    const day = [{ routine: "a", cost: 25 }, { routine: "b", cost: 5 }];
    const d = new Digest(async (p) => (sent.push(p), 1), async () => [], join(mkdtempSync(join(tmpdir(), "digest-")), "digest.json"), () => now, () => ({ answered: 0, left: 0 }), () => day);
    d.save({ enabled: false, time: "18:00", tz: "Asia/Singapore", budget: null, routineBudget: 20 });
    await d.tick();
    expect(sent.map((p) => p.title)).toEqual(["a has spent $25.00 today"]);
    now += 11 * 60_000;
    await d.tick();
    expect(sent.length).toBe(1);
    d.save({ enabled: false, time: "18:00", tz: "Asia/Singapore", budget: null, routineBudget: 10 });
    await d.tick();
    expect(sent.length).toBe(2);
    d.save({ enabled: false, time: "18:00", tz: "Asia/Singapore", budget: null }); // an older client: the limit stays
    expect(d.get().routineBudget).toBe(10);
  });
  test("a limit that is no positive number is refused, and a missing one leaves the setting out of the parse", () => {
    const base = { enabled: true, time: "07:05", tz: "UTC" };
    for (const routineBudget of [0, -1, "5", NaN]) expect(parseDigestInput({ ...base, routineBudget })).toBeNull();
    expect(parseDigestInput({ ...base, routineBudget: 12.345 })!.routineBudget).toBe(12.35);
    expect(parseDigestInput({ ...base, routineBudget: null })!.routineBudget).toBeNull();
    expect("routineBudget" in parseDigestInput(base)!).toBe(false);
  });
});

describe("the routine line", () => {
  test("totals the priced routines, names the dearest three and counts the rest; no priced routine, no line", () => {
    expect(routinesLine([{ routine: "a", cost: 39.1 }, { routine: "b", cost: 20.2 }])).toBe("routines \u00b7 $59.30 (a $39.10, b $20.20)");
    expect(routinesLine([{ routine: "a", cost: 1 }, { routine: "b", cost: 4 }, { routine: "c", cost: 2 }, { routine: "d", cost: 3 }, { routine: "e", cost: 0 }])).toBe("routines \u00b7 $10.00 (b $4.00, d $3.00, c $2.00, 1 more)");
    expect(routinesLine([{ routine: "x", cost: 0 }])).toBeNull();
    expect(routinesLine([])).toBeNull();
  });
  test("comes before autopilot's line in the summary", () => {
    const body = digestPayload([total({})], { answered: 1, left: 0 }, [{ routine: "a", cost: 2 }]).body.split("\n");
    expect(body.slice(-2)).toEqual(["routines \u00b7 $2.00 (a $2.00)", "autopilot \u00b7 answered 1"]);
  });
});

describe("digestPayload", () => {
  test("headline sums cost and tokens; an agent with no price shows tokens only", () => {
    const p = digestPayload([total({}), total({ source: "claude", cost: 0.25, tokens: 900_000, requests: 1 }), total({ source: "agy", cost: null, tokens: 40_000 }), total({ source: "omp", available: false })]);
    expect(p.title).toBe("Today: $1.75 · 3.4M tokens");
    expect(p.body.split("\n")).toEqual(["omp · $1.50 · 2.5M tokens · 3 requests", "claude · $0.25 · 900K tokens · 1 request", "agy · 40K tokens · 3 requests"]);
    expect([p.kind, p.paneId, p.tag, p.view]).toEqual(["digest", null, "digest", "stats"]);
  });
  test("adds what autopilot did, and nothing when it did nothing", () => {
    const t = [total({})];
    expect(digestPayload(t, { answered: 3, left: 1 }).body.split("\n").at(-1)).toBe("autopilot · answered 3, left 1 for you");
    expect(digestPayload(t, { answered: 2, left: 0 }).body.split("\n").at(-1)).toBe("autopilot · answered 2");
    expect(digestPayload(t, { answered: 3, left: 2, resolved: 1 }).body.split("\n").at(-1)).toBe("autopilot · answered 3, left 2 for you (1 still open)");
    expect(digestPayload(t, { answered: 0, left: 0 }).body).toBe(digestPayload(t).body);
  });
  test("says so when nothing ran", () => {
    expect(digestPayload([total({ requests: 0 })]).title).toBe("Today: no agent activity");
  });
});

describe("Digest", () => {
  const make = (totals: AgentTotal[], start = AT_18 - 3_600_000) => {
    const sent: PushPayload[] = [];
    let now = start;
    const d = new Digest(async (p) => (sent.push(p), 1), async () => totals, join(mkdtempSync(join(tmpdir(), "digest-")), "digest.json"), () => now, () => ({ answered: 2, left: 1 }), () => []);
    return { d, sent, at: (t: number) => (now = t) };
  };
  const on = { enabled: true, time: "18:00", tz: "Asia/Singapore", budget: null };

  test("sends once when its time comes, then not again that day", async () => {
    const { d, sent, at } = make([total({})]);
    d.save(on);
    expect(await d.tick()).toBe(false);
    at(AT_18);
    expect(await d.tick()).toBe(true);
    at(AT_18 + 600_000);
    expect(await d.tick()).toBe(false);
    at(AT_18 + 86_400_000);
    expect(await d.tick()).toBe(true);
    expect(sent.length).toBe(2);
  });
  test("the summary, scheduled or on request, carries what autopilot did that day", async () => {
    const { d, sent, at } = make([total({})]);
    d.save(on);
    at(AT_18);
    await d.tick();
    await d.sendNow();
    expect(sent.map((p) => p.body.split("\n").at(-1))).toEqual(["autopilot · answered 2, left 1 for you", "autopilot · answered 2, left 1 for you"]);
  });
  test("turning it on after the time has passed starts tomorrow, not at once", async () => {
    const { d, sent, at } = make([total({})], AT_18 + 3_600_000);
    d.save(on);
    expect(await d.tick()).toBe(false);
    at(AT_18 + 86_400_000);
    expect(await d.tick()).toBe(true);
    expect(sent.length).toBe(1);
  });
  test("a day with no activity sends nothing but is still marked done", async () => {
    const { d, sent, at } = make([total({ requests: 0 })]);
    d.save(on);
    at(AT_18);
    expect(await d.tick()).toBe(false);
    expect(d.get().lastSent).toBe("2026-12-04");
    expect(sent.length).toBe(0);
  });
  test("the budget warning goes out once a day, when the day's cost first passes it, and is checked afresh when the limit changes", async () => {
    let totals = [total({ cost: 4 })];
    const sent: PushPayload[] = [];
    let now = AT_18 - 3_600_000;
    const d = new Digest(async (p) => (sent.push(p), 1), async () => totals, join(mkdtempSync(join(tmpdir(), "digest-")), "digest.json"), () => now);
    d.save({ ...on, enabled: false, budget: 5 });
    await d.tick();
    expect(sent.length).toBe(0);
    totals = [total({ cost: 6 })];
    now += 5 * 60_000; // too soon after the last look: stats are not refreshed every minute
    await d.tick();
    expect(sent.length).toBe(0);
    now += 6 * 60_000;
    await d.tick();
    expect(sent.map((p) => [p.kind, p.title])).toEqual([["budget", "Over today's budget: $6.00 of $5.00"]]);
    now += 11 * 60_000;
    await d.tick();
    expect(sent.length).toBe(1);
    d.save({ ...on, enabled: false, budget: 5.5 });
    await d.tick();
    expect(sent.length).toBe(2);
    now += 86_400_000;
    await d.tick();
    expect(sent.length).toBe(3);
  });
  test("an agent with no price does not count toward the budget", () => {
    const p = budgetPayload([total({ cost: 2 }), total({ source: "agy", cost: null, tokens: 9e9 })], 1);
    expect(p.title).toBe("Over today's budget: $2.00 of $1.00");
    expect(p.view).toBe("stats");
  });
  test("sendNow always sends, and the settings file is private", async () => {
    const { d, sent } = make([total({ requests: 0 })]);
    expect(await d.sendNow()).toBe(1);
    expect(sent[0]!.title).toBe("Today: no agent activity");
    d.save(on);
    expect((statSync((d as unknown as { file: string }).file).mode & 0o777).toString(8)).toBe("600");
  });
});

describe("routes and device preferences", () => {
  test("saving and the test send need the write token; reading needs sign-in", async () => {
    const sent: PushPayload[] = [];
    const d = new Digest(async (p) => (sent.push(p), 2), async () => [total({})], join(mkdtempSync(join(tmpdir(), "digest-")), "digest.json"));
    const call = (method: string, path: string, body?: unknown, auth = true) => handleDigest(new Request(`http://x${path}`, { method, headers: { ...(auth && { authorization: "Bearer t" }), "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }), new URL(`http://x${path}`), "t", d);
    expect((await call("POST", "/api/digest", on0, false))!.status).toBe(401);
    expect((await call("POST", "/api/digest", { enabled: true, time: "99:00", tz: "UTC" }))!.status).toBe(400);
    expect(await (await call("POST", "/api/digest", on0))!.json()).toEqual({ ok: true, ...on0 });
    expect(await (await call("GET", "/api/digest"))!.json()).toEqual({ ok: true, ...on0 });
    expect(await (await call("POST", "/api/digest/test"))!.json()).toEqual({ ok: true, sent: 2 });
    expect(sent.length).toBe(1);
  });
  test("a device that never chose gets the summary; one that turned it off does not; quiet hours hold it back", () => {
    const base = { finish: true, needs: true, idle: true, quiet: null };
    expect(wants(base, "digest", AT_18)).toBe(true);
    expect(wants({ ...base, digest: false }, "digest", AT_18)).toBe(false);
    expect(wants({ ...base, digest: false }, "budget", AT_18)).toBe(true);
    expect(wants({ ...base, budget: false }, "budget", AT_18)).toBe(false);
    expect(wants({ ...base, quiet: { from: "17:00", to: "19:00", tz: "Asia/Singapore" } }, "digest", AT_18)).toBe(false);
    expect(parsePrefs({ ...base, digest: false })).toEqual({ ...base, digest: false });
    expect(parsePrefs({ ...base, digest: "no" })).toBeNull();
  });
});
const on0 = { enabled: true, time: "18:00", tz: "UTC", budget: null, routineBudget: null };
