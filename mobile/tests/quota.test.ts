import { afterAll, describe, expect, test } from "bun:test";
import { parseQuota, readQuota } from "../quota.ts";
import { quotaPart, quotaTone, quotaWorst, resetLabel } from "../web/src/logic.ts";

const RAW = {
  fetched_at: 1000,
  agy: { five_hour: { remaining: 100, resets_at: 5 }, seven_day: { remaining: 88.5, resets_at: 6 }, tp_five_hour: { remaining: 100 }, tp_seven_day: { remaining: 0.5 } },
  claude: { five_hour: { remaining: 62, resets_at: 7 }, seven_day: { remaining: 90, resets_at: 8 } },
  omp_extra: [{ email: "leon+dept-3@vinova.sg", five_hour: { remaining: 70 }, seven_day: { remaining: 27 } }],
};

describe("parseQuota", () => {
  test("maps every provider with 5h and 7d windows", () => {
    const q = parseQuota(RAW);
    expect(q.fetchedAt).toBe(1000);
    expect(q.providers.map((p) => p.label)).toEqual(["Claude", "agy", "agy 3p", "omp dept-3"]);
    expect(q.providers[2]!.windows[1]).toEqual({ key: "7d", remaining: 0.5, resetsAt: null });
  });
  test("drops providers or windows with no usable numbers and clamps range", () => {
    const q = parseQuota({ claude: { five_hour: { remaining: 150 }, seven_day: { remaining: "x" } }, agy: {} });
    expect(q.providers).toHaveLength(1);
    expect(q.providers[0]!.windows).toEqual([{ key: "5h", remaining: 100, resetsAt: null }]);
  });
  test("a missing or corrupt cache yields an empty snapshot", () => {
    expect(readQuota("/nonexistent/quota.json")).toEqual({ fetchedAt: null, providers: [] });
    expect(parseQuota("junk").providers).toEqual([]);
  });
});

describe("quota display helpers", () => {
  test("tone thresholds", () => {
    expect([quotaTone(100), quotaTone(40), quotaTone(39.9), quotaTone(15), quotaTone(14.9), quotaTone(0)]).toEqual(["ok", "ok", "warn", "warn", "bad", "bad"]);
  });
  test("resetLabel formats minutes, hours and days; past resets are now", () => {
    const now = 1_000_000_000;
    expect(resetLabel(now / 1000 + 90 * 60, now)).toBe("1h 30m");
    expect(resetLabel(now / 1000 + 5 * 60, now)).toBe("5m");
    expect(resetLabel(now / 1000 + 3 * 86400 + 4 * 3600, now)).toBe("3d 4h");
    expect(resetLabel(now / 1000 - 10, now)).toBe("now");
  });
  test("quotaPart adds the reset time and tone only where low", () => {
    const now = 1_000_000_000_000;
    const at = (m: number) => Math.floor(now / 1000) + m * 60;
    expect(quotaPart({ key: "5h", remaining: 80, resetsAt: at(60) }, now)).toEqual({ key: "5h", text: "5h 80%", tone: "ok" });
    expect(quotaPart({ key: "7d", remaining: 8.4, resetsAt: at(120) }, now)).toEqual({ key: "7d", text: "7d 8.4% (resets in 2h 0m)", tone: "bad" });
  });
  test("quotaWorst shows each provider's tightest window, the one that decides whether work is blocked", () => {
    expect(
      quotaWorst([
        { id: "alibaba", label: "Alibaba", windows: [{ key: "month", label: "Monthly Credits", remaining: 43, resetsAt: null }] },
        { id: "claude", label: "Claude", windows: [{ key: "5h", remaining: 100, resetsAt: null }, { key: "7d", remaining: 0, resetsAt: null }] },
        { id: "empty", label: "empty", windows: [] },
        { id: "agy", label: "agy", windows: [{ key: "5h", remaining: 32, resetsAt: null }, { key: "7d", remaining: 81, resetsAt: null }] },
      ]),
    ).toEqual([
      { id: "claude", label: "Claude", text: "7d 0.0%", tone: "bad" },
      { id: "agy", label: "agy", text: "5h 32%", tone: "warn" },
      { id: "alibaba", label: "Alibaba", text: "43%", tone: "ok" },
    ]);
  });

});

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { quotaReader, refreshCommand } from "../quota-refresh.ts";

describe("refreshing a stale quota cache", () => {
  const dir = mkdtempSync(join(tmpdir(), "quota-"));
  const file = join(dir, "q.json");
  const write = (at: number) => writeFileSync(file, JSON.stringify({ fetched_at: at, claude: { five_hour: { remaining: 50 } } }));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  test("finds the status-bar script in tmux's options, or takes the override", () => {
    const opts = 'status-format[1] "#[x] #(/nix/store/a-python3/bin/python3 /nix/store/b-ai-quota-status.py --theme dark-red --pane #{pane_id})"';
    expect(refreshCommand(opts, {})).toEqual(["/nix/store/a-python3/bin/python3", "/nix/store/b-ai-quota-status.py"]);
    expect(refreshCommand("status-right #(/bin/other)", {})).toBeNull();
    expect(refreshCommand(opts, { MOBILE_QUOTA_REFRESH: "/bin/q --x" })).toEqual(["/bin/q", "--x"]);
  });

  test("a fresh cache is not refreshed; a stale one is, once, and read again", async () => {
    let t = 1_000_000_000_000;
    let runs = 0;
    const read = quotaReader({ now: () => t, run: async () => { runs++; write(t / 1000); } });
    write(t / 1000 - 10);
    expect((await read(file)).fetchedAt).toBe(t / 1000 - 10);
    expect(runs).toBe(0);
    write(t / 1000 - 4000);
    expect((await read(file)).fetchedAt).toBe(t / 1000);
    expect(runs).toBe(1);
  });

  test("a refresh that fails or is slow still answers with the old cache, and is not retried for a minute", async () => {
    let t = 1_000_000_000_000;
    let runs = 0;
    const read = quotaReader({ now: () => t, run: () => { runs++; return new Promise<void>(() => {}); }, waitMs: 20 });
    write(t / 1000 - 4000);
    expect((await read(file)).fetchedAt).toBe(t / 1000 - 4000);
    expect((await read(file)).fetchedAt).toBe(t / 1000 - 4000);
    expect(runs).toBe(1);
  });
});
