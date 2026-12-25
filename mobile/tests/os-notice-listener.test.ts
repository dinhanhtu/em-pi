import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { OsNoticeListener, parseNotify } from "../os-notice-listener.ts";
import { OsNoticeLog } from "../os-notices.ts";

const dir = mkdtempSync(join(tmpdir(), "os-listen-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const line = (member: string, data: unknown[], us = 1_700_000_000_500_000) =>
  JSON.stringify({ type: "method_call", member, "timestamp-realtime": us, payload: { type: "susssasa{sv}i", data } });
const notify = (app: string, summary: string, body: string, entry?: string) =>
  line("Notify", [app, 0, "", summary, body, [], entry ? { "desktop-entry": { type: "s", data: entry } } : {}, -1]);

describe("os notice listener", () => {
  test("reads a Notify call, falls back to the desktop entry for a nameless app, ignores other calls and junk", () => {
    expect(parseNotify(notify("Teams", "Ann", "lunch?"))).toEqual({ app: "Teams", title: "Ann", body: "lunch?", at: 1_700_000_000_500 });
    expect(parseNotify(notify("", "Ann", "hi", "teams"))?.app).toBe("teams");
    expect(parseNotify(line("CloseNotification", [1]))).toBeNull();
    expect(parseNotify("not json")).toBeNull();
    expect(parseNotify(line("Notify", ["short"]))?.title).toBeUndefined();
  });

  test("lines split across reads are joined and every notice lands in the log", async () => {
    const log = new OsNoticeLog(join(dir, "n.json"), () => 1_700_000_001_000);
    const text = `${notify("Teams", "Ann", "one")}\n${notify("Mail", "Inv", "two")}\n`;
    const half = Math.floor(text.length / 2);
    const l = new OsNoticeListener(log, ["bun", "-e", `process.stdout.write(${JSON.stringify(text.slice(0, half))}); await Bun.sleep(100); process.stdout.write(${JSON.stringify(text.slice(half))})`]);
    l.start();
    for (let i = 0; i < 50 && log.list().length < 2; i++) await Bun.sleep(100);
    l.stop();
    expect(log.list().map((n) => n.title).sort()).toEqual(["Ann", "Inv"]);
  });
});
