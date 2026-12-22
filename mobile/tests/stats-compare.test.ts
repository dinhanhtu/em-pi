import { describe, expect, test } from "bun:test";
import { barAt, barDetail, peakLabel, restLabel, shareLabel, versusBefore } from "../web/src/statsCompare.ts";

const before = { requests: 10, cost: 4, tokens: 1000 };

describe("versusBefore", () => {
  test("says how far the cost moved against the stretch before, in the range's words", () => {
    expect(versusBefore("7d", 5, before, "cost")).toBe("+25% vs the 7 days before");
    expect(versusBefore("today", 1, before, "cost")).toBe("\u221275% vs yesterday so far");
    expect(versusBefore("30d", 4, before, "cost")).toBe("same as the 30 days before");
  });
  test("a jump of three times or more reads as a multiple, not thousands of percent", () => {
    expect(versusBefore("today", 400, { requests: 1, cost: 4, tokens: 1 }, "cost")).toBe("100\u00d7 yesterday so far");
    expect(versusBefore("7d", 11, before, "cost")).toBe("+175% vs the 7 days before");
  });
  test("tokens use the token figures", () => {
    expect(versusBefore("7d", 1500, before, "tokens")).toBe("+50% vs the 7 days before");
  });
  test("is silent with no earlier stretch or nothing in it to divide by", () => {
    expect(versusBefore("all", 5, before, "cost")).toBeNull();
    expect(versusBefore("7d", 5, null, "cost")).toBeNull();
    expect(versusBefore("7d", 5, { requests: 0, cost: 0, tokens: 0 }, "cost")).toBeNull();
  });
});

describe("shareLabel", () => {
  test("rounds a row's share of the range's whole and never reads a tiny row as zero", () => {
    expect(shareLabel(3.8, 10)).toBe("38%");
    expect(shareLabel(0.04, 10)).toBe("<1%");
    expect(shareLabel(10, 10)).toBe("100%");
  });
  test("has nothing to say with no whole or an empty row", () => {
    expect(shareLabel(5, 0)).toBeNull();
    expect(shareLabel(0, 10)).toBeNull();
    expect(shareLabel(5, Number.NaN)).toBeNull();
  });
});

describe("restLabel", () => {
  const usd = (n: number) => `$${n.toFixed(2)}`;
  test("totals what the listed rows leave out of the whole, with its share", () => {
    expect(restLabel([5, 3], 10, usd)).toBe("$2.00 20% in everything else");
    expect(restLabel([9.99], 10, usd)).toBe("$0.01 <1% in everything else");
  });
  test("says nothing when the rows are the whole, float dust included", () => {
    expect(restLabel([0.1, 0.2], 0.1 + 0.2, usd)).toBeNull();
    expect(restLabel([], 0, usd)).toBeNull();
  });
});

describe("barDetail", () => {
  test("names the bucket, its figure and its request count, singular for one", () => {
    expect(barDetail("Dec 20", "$12.30", 340)).toBe("Dec 20: $12.30, 340 requests");
    expect(barDetail("14:00", "$0.10", 1)).toBe("14:00: $0.10, 1 request");
  });
});

describe("barAt", () => {
  test("splits the plot's width evenly between the bars", () => {
    expect(barAt(10, 10, 300, 30)).toBe(0);
    expect(barAt(25, 10, 300, 30)).toBe(1);
    expect(barAt(309, 10, 300, 30)).toBe(29);
  });
  test("a finger past either end holds the end bar", () => {
    expect(barAt(0, 10, 300, 30)).toBe(0);
    expect(barAt(500, 10, 300, 30)).toBe(29);
  });
  test("nothing to point at without bars or width", () => {
    expect(barAt(5, 0, 300, 0)).toBeNull();
    expect(barAt(5, 0, 0, 10)).toBeNull();
  });
});

describe("peakLabel", () => {
  const usd = (n: number) => `$${n.toFixed(2)}`;
  const bars = [{ label: "Dec 19", cost: 3 }, { label: "Dec 20", cost: 12.3 }, { label: "Dec 21", cost: 12.3 }];
  test("names the tallest bar, the latest one on a tie", () => {
    expect(peakLabel(bars, (p) => p.cost, usd)).toBe("peak $12.30 on Dec 21");
  });
  test("names no day when every bar is empty", () => {
    expect(peakLabel([{ label: "Dec 19" }, { label: "Dec 20" }], () => 0, usd)).toBe("peak $0.00");
    expect(peakLabel([], () => 0, usd)).toBe("peak $0.00");
  });
});
