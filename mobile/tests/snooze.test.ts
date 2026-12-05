import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SnoozeStore, snoozable } from "../snooze.ts";
import type { PushPayload } from "../push.ts";

const dir = mkdtempSync(join(tmpdir(), "snooze-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const p = (kind: PushPayload["kind"]): PushPayload => ({ title: "t", body: "b", paneId: "%1", tag: "x", kind });

describe("snooze", () => {
  test("lasts its minutes, survives a restart, is private, and ending it lifts it", () => {
    const f = join(dir, "a.json");
    const s = new SnoozeStore(f);
    expect(s.until(0)).toBeNull();
    s.set(60, 1000);
    expect(s.until(1000 + 59 * 60_000)).toBe(1000 + 60 * 60_000);
    expect(s.until(1000 + 60 * 60_000)).toBeNull();
    expect(new SnoozeStore(f).until(2000)).toBe(1000 + 60 * 60_000);
    expect((statSync(f).mode & 0o777).toString(8)).toBe("600");
    s.set(0, 2000);
    expect(new SnoozeStore(f).until(2000)).toBeNull();
  });

  test("setting before any read does not lose the value to a later file read", () => {
    const s = new SnoozeStore(join(dir, "b.json"));
    s.set(240, 0);
    expect(s.until(1)).toBe(240 * 60_000);
  });

  test("while snoozed no kind is delivered, a question included; afterwards delivery resumes", async () => {
    const sent: string[] = [];
    const s = new SnoozeStore(join(dir, "c.json"));
    let now = 0;
    const d = snoozable(async (x) => (sent.push(x.kind ?? "none"), 1), s, () => now);
    s.set(60, 0);
    for (const k of ["needs", "finish", "idle", "digest", "quota", undefined] as const) expect(await d(p(k))).toBe(0);
    expect(sent).toEqual([]);
    now = 60 * 60_000;
    expect(await d(p("needs"))).toBe(1);
    expect(sent).toEqual(["needs"]);
  });
});

describe("/api/snooze", () => {
  let store: SnoozeStore | undefined;
  const call = async (method: string, token: string | null, body?: unknown, auth = "Bearer tok") => {
    const { handleSnooze } = await import("../snooze-routes.ts");
    const url = new URL("http://x/api/snooze");
    store ??= new SnoozeStore(join(dir, "route.json"));
    return (await handleSnooze(new Request(url.href, { method, headers: { authorization: auth, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }), url, token, store))!;
  };

  test("rejects other lengths and a wrong token, and a valid request shows up in a read", async () => {
    expect((await call("POST", "tok", { minutes: 5 })).status).toBe(400);
    expect((await call("POST", "tok", { minutes: "60" })).status).toBe(400);
    expect((await call("POST", "tok", { minutes: 60 }, "Bearer nope")).status).toBe(401);
    expect((await call("GET", "tok", undefined, "Bearer nope")).status).toBe(401);
    const set = (await (await call("POST", "tok", { minutes: 60 })).json()) as { until: number };
    expect(set.until).toBeGreaterThan(Date.now() + 59 * 60_000);
    expect(((await (await call("GET", "tok")).json()) as { until: number }).until).toBe(set.until);
    expect(((await (await call("POST", "tok", { minutes: 0 })).json()) as { until: number | null }).until).toBeNull();
  });
});
