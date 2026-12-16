import { describe, expect, test } from "bun:test";
import { dayHeading, dayHeadings } from "../web/src/sessionDays.ts";

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
const now = at(2026, 12, 16, 9);

describe("session day headings", () => {
  test("names today and yesterday by the local calendar day, not by 24 hours", () => {
    expect(dayHeading(at(2026, 12, 16, 0), now)).toBe("Today");
    expect(dayHeading(at(2026, 12, 15, 23), now)).toBe("Yesterday"); // 10 hours ago, still yesterday's date
    expect(dayHeading(at(2026, 12, 14, 12), now)).toBe("Mon 14 Dec");
  });

  test("an earlier year shows the year; yesterday works across a month boundary", () => {
    expect(dayHeading(at(2025, 12, 14), now)).toContain("2025");
    expect(dayHeading(at(2026, 11, 30), at(2026, 12, 1, 8))).toBe("Yesterday");
  });

  test("a heading goes only on the first row of each day", () => {
    const rows = [
      { id: "a", updated: at(2026, 12, 16, 8) },
      { id: "b", updated: at(2026, 12, 16, 1) },
      { id: "c", updated: at(2026, 12, 15, 20) },
      { id: "d", updated: at(2026, 12, 10, 20) },
    ];
    expect([...dayHeadings(rows, now)]).toEqual([["a", "Today"], ["c", "Yesterday"], ["d", "Thu 10 Dec"]]);
    expect(dayHeadings([], now).size).toBe(0);
  });
});
