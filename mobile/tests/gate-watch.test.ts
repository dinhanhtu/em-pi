import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { GateWatch } from "../gate-watch.ts";
import type { PushPayload } from "../push.ts";

const tmp = mkdtempSync(join(tmpdir(), "em-gate-watch-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

let seq = 0;
const makeDir = () => {
  const d = join(tmp, `d${seq++}`);
  mkdirSync(d, { recursive: true });
  return d;
};

const writeGate = (dir: string, id: string, overrides: Record<string, unknown> = {}) => {
  writeFileSync(
    join(dir, `${id}.json`),
    JSON.stringify({
      v: 1,
      id,
      routine: "daily",
      run: "2026-12-06",
      step: "pick",
      title: "Open gate",
      body: "First line\nSecond line",
      options: [{ id: "ok", label: "OK" }],
      multi: false,
      min: 1,
      created: new Date().toISOString(),
      expires: null,
      status: "open",
      answer: null,
      ...overrides,
    }),
  );
};

describe("GateWatch", () => {
  test("announces a newly seen open gate once, not twice", async () => {
    const dir = makeDir();
    const payloads: PushPayload[] = [];
    const watch = new GateWatch(async (p) => { payloads.push(p); return 1; }, () => dir);
    writeGate(dir, "new-gate");
    await watch.check();
    await watch.check();
    expect(payloads).toHaveLength(1);
    expect(payloads[0]?.tag).toBe("gate-new-gate");
    expect(payloads[0]?.kind).toBe("gate");
    expect(payloads[0]?.view).toBe("inbox");
  });

  test("uses the first line of body in the notification body", async () => {
    const dir = makeDir();
    const payloads: PushPayload[] = [];
    const watch = new GateWatch(async (p) => { payloads.push(p); return 1; }, () => dir);
    writeGate(dir, "body-gate");
    await watch.check();
    expect(payloads[0]?.body).toBe("First line");
  });

  test("does not announce answered, expired, or cancelled gates", async () => {
    const dir = makeDir();
    const payloads: PushPayload[] = [];
    const watch = new GateWatch(async (p) => { payloads.push(p); return 1; }, () => dir);
    writeGate(dir, "done1", { status: "answered", answer: { selected: ["ok"], by: "phone", at: new Date().toISOString() } });
    writeGate(dir, "done2", { status: "expired" });
    writeGate(dir, "done3", { status: "cancelled" });
    await watch.check();
    expect(payloads).toHaveLength(0);
  });

  test("does not announce gates created more than 24 h ago", async () => {
    const dir = makeDir();
    const payloads: PushPayload[] = [];
    const old = new Date(Date.now() - 25 * 3_600_000).toISOString();
    const watch = new GateWatch(async (p) => { payloads.push(p); return 1; }, () => dir);
    writeGate(dir, "old-gate", { created: old });
    await watch.check();
    expect(payloads).toHaveLength(0);
  });

  test("does not announce past-expiry gates even if still open", async () => {
    const dir = makeDir();
    const payloads: PushPayload[] = [];
    const watch = new GateWatch(async (p) => { payloads.push(p); return 1; }, () => dir);
    writeGate(dir, "exp-gate", { expires: "2020-01-01T00:00:00Z" });
    await watch.check();
    expect(payloads).toHaveLength(0);
  });

  test("announces a second gate on the next check", async () => {
    const dir = makeDir();
    const payloads: PushPayload[] = [];
    const watch = new GateWatch(async (p) => { payloads.push(p); return 1; }, () => dir);
    writeGate(dir, "first");
    await watch.check();
    writeGate(dir, "second");
    await watch.check();
    expect(payloads).toHaveLength(2);
    expect(payloads.map((p) => p.tag).sort()).toEqual(["gate-first", "gate-second"]);
  });

  test("handles a missing directory without throwing", async () => {
    const watch = new GateWatch(async () => 0, () => join(tmp, "missing-dir"));
    await expect(watch.check()).resolves.toBe(0);
  });
});
