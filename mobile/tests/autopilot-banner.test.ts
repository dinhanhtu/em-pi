import { describe, expect, test } from "bun:test";
import { untilLabel } from "../web/src/autopilotBanner.ts";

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
