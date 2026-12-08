import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleAlerts } from "../alert-routes.ts";
import { AlertLog, KEEP_MS, MAX_ALERTS, recordMuted, recorded } from "../alert-log.ts";
import type { PushPayload } from "../push.ts";
import { SnoozeStore, snoozable } from "../snooze.ts";
import { alertRoute, alertSub, filterAlerts } from "../web/src/logic.ts";
import { heldSince } from "../web/src/alertsSeen.ts";
import { parseHash } from "../web/src/hash.ts";

const dir = mkdtempSync(join(tmpdir(), "alerts-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
let n = 0;
const file = () => join(dir, `a${n++}.json`);
const p = (title: string, extra: Partial<PushPayload> = {}): PushPayload => ({ title, body: "b", paneId: "%1", tag: "t", kind: "needs", ...extra });

describe("alert log", () => {
  test("lists newest first with what a tap needs, keeps a restart, and stays private", () => {
    const f = file();
    let now = 1000;
    const log = new AlertLog(f, () => now);
    log.record(p("first"), false);
    now = 2000;
    log.record(p("quota low", { paneId: null, view: "stats", kind: "quota" }), true);
    expect(log.list().map((a) => [a.title, a.held, a.paneId, a.view, a.kind])).toEqual([["quota low", true, null, "stats", "quota"], ["first", false, "%1", null, "needs"]]);
    expect(new AlertLog(f, () => now).list().map((a) => a.title)).toEqual(["quota low", "first"]);
    expect((statSync(f).mode & 0o777).toString(8)).toBe("600");
  });

  test("a push with no kind (the test button) is kept with no kind, and long text is cut", () => {
    const log = new AlertLog(file());
    log.record({ title: "x".repeat(900), body: "y".repeat(900), paneId: null, tag: "t" }, false);
    const a = log.list()[0]!;
    expect(a.kind).toBeNull();
    expect([a.title.length, a.body.length]).toEqual([300, 300]);
  });

  test("keeps the newest MAX_ALERTS and drops what is past a week", () => {
    let now = 0;
    const log = new AlertLog(file(), () => now);
    log.record(p("old"), false);
    now = KEEP_MS + 1;
    expect(log.list()).toEqual([]);
    for (let i = 0; i < MAX_ALERTS + 5; i++) log.record(p(`n${i}`), false);
    const titles = log.list().map((a) => a.title);
    expect(titles).toHaveLength(MAX_ALERTS);
    expect(titles[0]).toBe(`n${MAX_ALERTS + 4}`);
    expect(titles).not.toContain("old");
  });

  test("clear empties it for good, and a damaged file reads as empty", () => {
    const f = file();
    const log = new AlertLog(f);
    log.record(p("a"), false);
    log.clear();
    expect(new AlertLog(f).list()).toEqual([]);
    const bad = file();
    writeFileSync(bad, "{not json");
    expect(new AlertLog(bad).list()).toEqual([]);
    writeFileSync(bad, JSON.stringify([{ nope: 1 }, { id: "1-1", at: Date.now(), title: "ok", body: "", kind: null, paneId: null, view: null, held: false }]));
    expect(new AlertLog(bad).list().map((a) => a.title)).toEqual(["ok"]);
  });
});

describe("recording before the snooze", () => {
  test("a snoozed notification is recorded as held and not sent; afterwards it is sent and not held", async () => {
    const log = new AlertLog(file());
    const sent: string[] = [];
    const snooze = new SnoozeStore(file());
    let now = 0;
    const deliver = recorded(snoozable(async (x) => (sent.push(x.title), 1), snooze, () => now), log, () => snooze.until(now) !== null);
    snooze.set(60, 0);
    expect(await deliver(p("while snoozed"))).toBe(0);
    now = 61 * 60_000;
    expect(await deliver(p("after"))).toBe(1);
    expect(sent).toEqual(["after"]);
    expect(log.list().map((a) => [a.title, a.held]).sort()).toEqual([["after", false], ["while snoozed", true]]);
  });

  test("a log that cannot be written does not stop the notification", async () => {
    const blocked = join(dir, "plain-file");
    writeFileSync(blocked, "x");
    const log = new AlertLog(join(blocked, "inside", "alerts.json")); // a directory cannot be made under a file
    const orig = console.warn;
    console.warn = () => {};
    try {
      expect(await recorded(async () => 7, log, () => false)(p("x"))).toBe(7);
    } finally {
      console.warn = orig;
    }
  });
});

describe("/api/alerts", () => {
  const call = async (method: string, path: string, auth: string | null = "Bearer tok", log = new AlertLog(file())) => {
    log.record(p("one"), false);
    const req = new Request(`http://x${path}`, { method, headers: auth ? { authorization: auth } : {} });
    const res = await handleAlerts(req, new URL(req.url), "tok", log);
    return { res, log };
  };

  test("lists for an authorised caller only", async () => {
    const ok = await call("GET", "/api/alerts");
    expect(ok.res!.status).toBe(200);
    expect(((await ok.res!.json()) as { alerts: unknown[] }).alerts).toHaveLength(1);
    expect((await call("GET", "/api/alerts", null)).res!.status).toBe(401);
    expect((await call("GET", "/api/alerts", "Bearer nope")).res!.status).toBe(401);
  });

  test("clearing needs the write token and empties the list", async () => {
    const denied = await call("POST", "/api/alerts/clear", "Bearer nope");
    expect(denied.res!.status).toBe(401);
    expect(denied.log.list()).toHaveLength(1);
    const done = await call("POST", "/api/alerts/clear");
    expect(done.res!.status).toBe(200);
    expect(done.log.list()).toEqual([]);
  });

  test("other paths and methods are not its own", async () => {
    expect((await call("DELETE", "/api/alerts")).res).toBeNull();
    expect((await call("GET", "/api/snooze")).res).toBeNull();
  });
});

describe("what the phone shows", () => {
  test("names the kind, the age, and whether a snooze held it", () => {
    const now = 10 * 3600_000;
    expect(alertSub({ kind: "needs", at: now - 12 * 60_000, held: false }, now)).toBe("needs you \u00b7 12m ago");
    expect(alertSub({ kind: "quota", at: now - 2 * 3600_000, held: true }, now)).toBe("quota \u00b7 2h ago \u00b7 held by snooze");
    expect(alertSub({ kind: null, at: now, held: false }, now)).toBe("alert \u00b7 just now");
    expect(alertSub({ kind: "newkind", at: now, held: false }, now)).toBe("newkind \u00b7 just now");
  });

  test("the alerts page has its own route", () => {
    expect(parseHash("#/alerts")).toEqual({ name: "alerts" });
  });

  test("only held alerts newer than the last visit count as missed", () => {
    const a = (at: number, held: boolean) => ({ at, held });
    expect(heldSince([a(5, true), a(3, true), a(4, false), a(1, true)], 2)).toBe(2);
    expect(heldSince([a(5, true)], 5)).toBe(0); // seen at that very moment
    expect(heldSince([], 0)).toBe(0);
    expect(heldSince([a(1, false)], 0)).toBe(0); // sent alerts reached the device already
  });
});

describe("alerts a pane mute held back", () => {
  test("are logged as muted, not as held by a snooze, and survive a reload", () => {
    const dir = mkdtempSync(join(tmpdir(), "empi-alerts-"));
    const file = join(dir, "alerts.json");
    const log = new AlertLog(file, () => 5000);
    recordMuted(log)({ title: "omp finished", body: "done", paneId: "%3", tag: "t", kind: "idle" });
    const [a] = new AlertLog(file, () => 5000).list();
    expect([a?.muted, a?.held, a?.paneId]).toEqual([true, false, "%3"]);
    expect(heldSince(new AlertLog(file, () => 5000).list(), 0)).toBe(0); // the snooze badge counts snoozes only
    rmSync(dir, { recursive: true, force: true });
  });
  test("say so in the list's second line", () => {
    expect(alertSub({ kind: "idle", at: 0, held: false, muted: true }, 60_000)).toBe("looks idle \u00b7 1m ago \u00b7 pane muted, not sent");
  });
});

describe("opening and filtering recent alerts", () => {
  test("tapping opens the pane, Stats, or Inbox, and leaves plain notices non-interactive", () => {
    expect(alertRoute({ paneId: "%12", view: null })).toBe("#/pane/%2512");
    expect(alertRoute({ paneId: null, view: "stats" })).toBe("#/stats");
    expect(alertRoute({ paneId: null, view: "inbox" })).toBe("#/inbox");
    expect(alertRoute({ paneId: null, view: null })).toBeNull();
  });

  test("held filter keeps alerts stopped by a snooze or a pane's mute", () => {
    const items = [
      { id: "1", held: false, muted: false },
      { id: "2", held: true, muted: false },
      { id: "3", held: false, muted: true },
    ];
    expect(filterAlerts(items, false).map((a) => a.id)).toEqual(["1", "2", "3"]);
    expect(filterAlerts(items, true).map((a) => a.id)).toEqual(["2", "3"]);
  });

  test("search matches every word across kind, title, body and held note, combined with Held", () => {
    const rich = [
      { id: "1", kind: "gate", title: "Routine failed: nightly-ci", body: "Stopped at test", held: false, muted: false },
      { id: "2", kind: "finish", title: "omp finished · em-pi", body: "All tests pass", held: true, muted: false },
      { id: "3", kind: "finish", title: "omp finished · koufu", body: "Ready", held: false, muted: true },
    ];
    expect(filterAlerts(rich, false, "finished em-pi").map((a) => a.id)).toEqual(["2"]);
    expect(filterAlerts(rich, false, "pane muted").map((a) => a.id)).toEqual(["3"]);
    expect(filterAlerts(rich, true, "finished").map((a) => a.id)).toEqual(["2", "3"]);
    expect(filterAlerts(rich, true, "nightly").map((a) => a.id)).toEqual([]);
  });
});
