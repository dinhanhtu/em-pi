import { describe, expect, test } from "bun:test";
import { extendingPresets, untilLabel } from "../web/src/autopilotBanner.ts";

// Local-time dates, so the checks hold in any time zone.
const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime();

describe("when autopilot stops", () => {
  test("later today is just the time", () => {
    expect(untilLabel(at(22, 23, 35), at(22, 16), "en-US")).toBe("11:35 PM");
  });
  test("past midnight is tomorrow, so 12:35 AM at 4 pm is not read as the hour just gone", () => {
    expect(untilLabel(at(23, 0, 35), at(22, 16), "en-US")).toBe("tomorrow 12:35 AM");
  });
  test("later than tomorrow names the weekday", () => {
    expect(untilLabel(at(25, 9), at(22, 16), "en-US")).toBe("Fri 09:00 AM");
  });
});

describe("extending autopilot that is already on", () => {
  const presets = [{ minutes: 60 }, { minutes: 240 }, { minutes: 720 }];
  const now = at(22, 16);
  test("with 3 hours left only the longer lengths are offered, since 1 hour would cut it short", () => {
    expect(extendingPresets(presets, now + 3 * 3_600_000, now).map((p) => p.minutes)).toEqual([240, 720]);
  });
  test("with 20 minutes left every length extends it", () => {
    expect(extendingPresets(presets, now + 20 * 60_000, now).map((p) => p.minutes)).toEqual([60, 240, 720]);
  });
  test("a length that ends exactly at the stop adds nothing and is not offered", () => {
    expect(extendingPresets(presets, now + 4 * 3_600_000, now).map((p) => p.minutes)).toEqual([720]);
  });
});
