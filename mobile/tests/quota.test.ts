import { describe, expect, test } from "bun:test";
import { parseQuota, readQuota } from "../quota.ts";
import { quotaTone, resetLabel } from "../web/src/logic.ts";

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
});
