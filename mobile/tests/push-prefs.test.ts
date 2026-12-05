import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handleAnswer } from "../answer-routes.ts";
import { buildPayload, buildWaitPayload } from "../notify.ts";
import { DEFAULT_PREFS, inQuietHours, parsePrefs, wants } from "../push-prefs.ts";
import { handlePrefs } from "../push-routes.ts";
import { SubscriptionStore, sendToAll, type Subscription } from "../push.ts";
import { wantsYesNo } from "../status.ts";

const dir = mkdtempSync(join(tmpdir(), "em-pi-prefs-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const sub = (n: number): Subscription => ({ endpoint: `https://push.example/${n}`, keys: { p256dh: "p", auth: "a" } });
const prefs = (over = {}) => ({ finish: true, needs: true, idle: true, quiet: null, ...over });
// 2026-12-03 14:30 UTC is 22:30 in Singapore and 14:30 in London.
const T = Date.parse("2026-12-03T14:30:00Z");

describe("parsePrefs", () => {
  test("takes a full set, with or without quiet hours", () => {
    expect(parsePrefs(prefs())).toEqual(prefs());
    expect(parsePrefs(prefs({ quiet: { from: "22:00", to: "07:00", tz: "Asia/Singapore" } }))!.quiet).toEqual({ from: "22:00", to: "07:00", tz: "Asia/Singapore" });
  });

  test("refuses anything partial or malformed", () => {
    for (const bad of [null, {}, prefs({ idle: "yes" }), { finish: true, needs: true }, prefs({ quiet: { from: "25:00", to: "07:00", tz: "UTC" } }), prefs({ quiet: { from: "22:00", to: "7:00", tz: "UTC" } }), prefs({ quiet: { from: "22:00", to: "07:00", tz: "Mars/Base" } }), prefs({ quiet: { from: "22:00", to: "07:00" } })]) expect(parsePrefs(bad)).toBeNull();
  });
});

describe("quiet hours", () => {
  const quiet = (from: string, to: string, tz: string) => ({ from, to, tz });

  test("a window that crosses midnight holds back late evening and early morning, in the device's own zone", () => {
    expect(inQuietHours(quiet("22:00", "07:00", "Asia/Singapore"), T)).toBe(true); // 22:30 there
    expect(inQuietHours(quiet("22:00", "07:00", "Europe/London"), T)).toBe(false); // 14:30 there
    expect(inQuietHours(quiet("22:00", "07:00", "Asia/Singapore"), Date.parse("2026-12-03T22:59:00Z"))).toBe(true); // 06:59
    expect(inQuietHours(quiet("22:00", "07:00", "Asia/Singapore"), Date.parse("2026-12-03T23:00:00Z"))).toBe(false); // 07:00 exactly: over
  });

  test("a same-day window, and an empty one", () => {
    expect(inQuietHours(quiet("13:00", "15:00", "UTC"), T)).toBe(true);
    expect(inQuietHours(quiet("15:00", "16:00", "UTC"), T)).toBe(false);
    expect(inQuietHours(quiet("09:00", "09:00", "UTC"), T)).toBe(false);
    expect(inQuietHours(null, T)).toBe(false);
  });
});

describe("which pushes a device gets", () => {
  test("by kind, defaulting to everything, and the test push always goes through", () => {
    expect(wants(undefined, "needs", T)).toBe(true);
    expect(wants(prefs({ idle: false }), "idle", T)).toBe(false);
    expect(wants(prefs({ idle: false }), "finish", T)).toBe(true);
    expect(wants(prefs({ finish: false, needs: false, idle: false, quiet: { from: "00:00", to: "23:59", tz: "UTC" } }), undefined, T)).toBe(true);
    expect(wants(prefs({ quiet: { from: "13:00", to: "15:00", tz: "UTC" } }), "needs", T)).toBe(false);
  });

  test("each notification says which kind it is", () => {
    const base = { paneId: "%1", agent: "omp", project: "em" };
    expect(buildPayload({ ...base, summary: "", source: "hook" }).kind).toBe("finish");
    expect(buildPayload({ ...base, summary: "", source: "idle" }).kind).toBe("idle");
    expect(buildWaitPayload({ ...base, question: "q" }).kind).toBe("needs");
  });

  test("Yes and No buttons only on a question a bare key answers", () => {
    const base = { paneId: "%1", agent: "omp", project: "em", question: "Continue? (y/n)" };
    expect(buildWaitPayload({ ...base, yesNo: true }).actions!.map((a) => a.action)).toEqual(["yes", "no", "reply"]);
    expect(buildWaitPayload(base).actions!.map((a) => a.action)).toEqual(["reply"]);
    expect(buildWaitPayload({ ...base, form: true }).actions).toBeUndefined(); // an ask form is answered with its card
  });

  test("a device only gets the kinds it asked for", async () => {
    const store = new SubscriptionStore(mkdtempSync(join(dir, "s-")));
    for (const n of [1, 2, 3]) store.add(sub(n));
    store.setPrefs(sub(2).endpoint, prefs({ needs: false }));
    store.setPrefs(sub(3).endpoint, prefs({ quiet: { from: "00:00", to: "23:59", tz: "UTC" } }));
    const got: string[] = [];
    const send = async (s: Subscription) => void got.push(s.endpoint.slice(-1));
    const r = await sendToAll(store, send, { title: "t", body: "b", paneId: "%1", tag: "x", kind: "needs" });
    expect(r.sent).toBe(1);
    expect(got).toEqual(["1"]);
    expect((await sendToAll(store, send, { title: "t", body: "b", paneId: null, tag: "test" })).sent).toBe(3);
  });

  test("subscribing again keeps the device's choices", () => {
    const store = new SubscriptionStore(mkdtempSync(join(dir, "s-")));
    store.add(sub(1));
    store.setPrefs(sub(1).endpoint, prefs({ idle: false }));
    store.add(sub(1));
    expect(store.prefs(sub(1).endpoint)).toEqual(prefs({ idle: false }));
    expect(store.prefs("https://push.example/none")).toBeNull();
    expect(store.setPrefs("https://push.example/none", DEFAULT_PREFS)).toBe(false);
  });
});

describe("the settings route", () => {
  const store = new SubscriptionStore(mkdtempSync(join(dir, "r-")));
  store.add(sub(1));
  const call = (body: unknown, auth = true, token: string | null = "t") => {
    const u = new URL("http://x/api/push/prefs");
    return handlePrefs(new Request(u.href, { method: "POST", headers: auth ? { authorization: "Bearer t" } : {}, body: JSON.stringify(body) }), u, token, store).then((r) => r!);
  };

  test("reads the defaults, saves a change, and says so for an unknown device or a bad set", async () => {
    expect(((await (await call({ endpoint: sub(1).endpoint })).json()) as { prefs: unknown }).prefs).toEqual(DEFAULT_PREFS);
    expect((await call({ endpoint: sub(1).endpoint, prefs: prefs({ idle: false }) })).status).toBe(200);
    expect(((await (await call({ endpoint: sub(1).endpoint })).json()) as { prefs: { idle: boolean } }).prefs.idle).toBe(false);
    expect((await call({ endpoint: "https://push.example/9" })).status).toBe(404);
    expect((await call({ endpoint: sub(1).endpoint, prefs: { finish: 1 } })).status).toBe(400);
    expect((await call({})).status).toBe(400);
    expect((await call({ endpoint: sub(1).endpoint }, false)).status).toBe(401);
    expect((await call({ endpoint: sub(1).endpoint }, true, null)).status).toBe(403);
  });
});

describe("answering a y/n question", () => {
  test("only a question a bare y or n answers", () => {
    expect(wantsYesNo("Run the migration?\nContinue? (y/n)")).toBe(true);
    expect(wantsYesNo("Apply? [Y/n]")).toBe(true);
    expect(wantsYesNo("Do you want to proceed?\n1. Yes\n2. No")).toBe(false); // a numbered menu: y does nothing
    expect(wantsYesNo("all done")).toBe(false);
    expect(wantsYesNo("(y/n)\n" + "output\n".repeat(20))).toBe(false); // scrolled out of view
  });

  const call = (body: unknown, path = "/api/panes/%25999/answer", auth = true, token: string | null = "t") => {
    const u = new URL(`http://x${path}`);
    return handleAnswer(new Request(u.href, { method: "POST", headers: auth ? { authorization: "Bearer t" } : {}, body: JSON.stringify(body) }), u, token).then((r) => r!);
  };

  test("needs a sign-in, a real pane id and yes or no, and a pane that is gone is a 404 (nothing is sent)", async () => {
    expect((await call({ answer: "yes" }, undefined, false)).status).toBe(401);
    expect((await call({ answer: "yes" }, undefined, true, null)).status).toBe(403);
    expect((await call({ answer: "yes" }, "/api/panes/bad/answer")).status).toBe(400);
    expect((await call({ answer: "maybe" })).status).toBe(400);
    expect((await call({ answer: "yes" })).status).toBe(404);
  });
});

describe("the stalled alert is the one that is off until a device asks", () => {
  const base = { finish: true, needs: true, idle: true, quiet: null };
  test("a device that never chose gets everything else but not this", () => {
    expect(wants(undefined, "stalled", 0)).toBe(false);
    expect(wants(DEFAULT_PREFS, "stalled", 0)).toBe(false);
    expect(wants(undefined, "quota", 0)).toBe(true);
    expect(wants({ ...base, stalled: false }, "stalled", 0)).toBe(false);
  });
  test("a device that turned it on gets it, except in its quiet hours", () => {
    expect(wants({ ...base, stalled: true }, "stalled", 0)).toBe(true);
    const night = { from: "00:00", to: "23:59", tz: "UTC" };
    expect(wants({ ...base, stalled: true, quiet: night }, "stalled", Date.UTC(2026, 11, 5, 12, 0))).toBe(false);
  });
  test("the setting is saved with the other prefs, and only a boolean is accepted", () => {
    expect(parsePrefs({ ...base, stalled: true })).toEqual({ ...base, stalled: true });
    expect(parsePrefs({ ...base })).toEqual(base);
    expect(parsePrefs({ ...base, stalled: "yes" })).toBeNull();
  });
});
