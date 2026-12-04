import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parsePrefs, wants } from "../push-prefs.ts";
import { QuotaWatch, lowWindows, quotaPayload, untilLabel } from "../quota-watch.ts";
import { parseQuota } from "../quota.ts";

const win = (r: number, at: number) => ({ remaining: r, resets_at: at });
const snap = (five: number, at: number, seven = 80) => parseQuota({ fetched_at: 1, claude: { five_hour: win(five, at), seven_day: win(seven, 9e9) } });

describe("lowWindows", () => {
  test("warns for a window at or under 10% once, and again only after it rolled over", () => {
    const first = lowWindows(snap(8, 1000), {});
    expect(first.due.map((d) => `${d.label} ${d.window}`)).toEqual(["Claude 5h"]);
    expect(lowWindows(snap(5, 1000.4), first.seen).due).toEqual([]); // the same window read again, reset time jittering
    expect(lowWindows(snap(5, 1000 + 5 * 3600), first.seen).due).toHaveLength(1); // the next 5h window
  });
  test("a window above the limit never warns, and 10% exactly does", () => {
    expect(lowWindows(snap(10.5, 1000), {}).due).toEqual([]);
    expect(lowWindows(snap(10, 1000), {}).due).toHaveLength(1);
  });
  test("both windows can warn, each on its own", () => {
    expect(lowWindows(snap(3, 1000, 4), {}).due.map((d) => d.window)).toEqual(["5h", "7d"]);
  });
});

describe("the warning", () => {
  test("names the account, what is left and when it resets", () => {
    const [low] = lowWindows(snap(7.6, 1000 + 4500), {}).due;
    expect(quotaPayload(low!, 1_000_000)).toMatchObject({ title: "Claude 5h quota low: 8% left", body: "Resets in 1h 15m.", kind: "quota", view: "stats" });
    expect(untilLabel(-5)).toBe("now");
    expect(untilLabel(3 * 86400 + 4 * 3600)).toBe("3d 4h");
  });
  test("a device that turned it off, or is in quiet hours, does not get it", () => {
    expect(wants({ finish: true, needs: true, idle: true, quota: false, quiet: null }, "quota", 0)).toBe(false);
    expect(wants(undefined, "quota", 0)).toBe(true);
    expect(parsePrefs({ finish: true, needs: true, idle: true, quota: false })?.quota).toBe(false);
    expect(parsePrefs({ finish: true, needs: true, idle: true, quota: "no" })).toBeNull();
  });
});

describe("QuotaWatch", () => {
  const dir = mkdtempSync(join(tmpdir(), "qwatch-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  test("sends each low window once, across a restart, and remembers it in a private file", async () => {
    const file = join(dir, "alerts.json");
    const sent: string[] = [];
    const make = () => new QuotaWatch(async (p) => (sent.push(p.title), 1), async () => snap(4, 1000), file, () => 0, () => 10);
    expect(await make().check()).toBe(1);
    expect(await make().check()).toBe(0);
    expect(sent).toEqual(["Claude 5h quota low: 4% left"]);
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ "claude|5h": 1000 });
  });
  test("nothing low writes nothing", async () => {
    const file = join(dir, "none.json");
    expect(await new QuotaWatch(async () => 1, async () => snap(50, 1000), file, () => 0, () => 10).check()).toBe(0);
    expect(existsSync(file)).toBe(false);
  });
});

describe("the warning level", () => {
  const dir = mkdtempSync(join(tmpdir(), "qlevel-watch-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  test("a higher level warns on a window that 10% would not", () => {
    expect(lowWindows(snap(25, 1000), {}, 10).due).toEqual([]);
    expect(lowWindows(snap(25, 1000), {}, 30).due).toHaveLength(1);
  });
  test("the level is read at each check, so a change applies to the next one", async () => {
    let level = 10;
    const sent: string[] = [];
    const file = join(dir, "level-seen.json");
    const watch = new QuotaWatch(async (p) => (sent.push(p.title), 1), async () => snap(25, 1000), file, () => 0, () => level);
    expect(await watch.check()).toBe(0);
    level = 30;
    expect(await watch.check()).toBe(1);
  });
});
