import { describe, expect, test } from "bun:test";
import { ttlCache } from "../ttl-cache.ts";

describe("ttlCache", () => {
  test("a repeat inside the time reuses the answer, a later one or another key loads again", () => {
    let now = 1000;
    let loads = 0;
    const get = ttlCache<number>(30_000, () => now);
    const load = () => ++loads;
    expect(get("today", load)).toBe(1);
    now += 29_999;
    expect(get("today", load)).toBe(1);
    expect(get("7d", load)).toBe(2);
    now += 1;
    expect(get("today", load)).toBe(3);
    expect(loads).toBe(3);
  });

  test("a load that throws is not remembered", () => {
    const get = ttlCache<number>(30_000, () => 0);
    expect(() => get("k", () => { throw new Error("locked"); })).toThrow("locked");
    expect(get("k", () => 7)).toBe(7);
  });
});
