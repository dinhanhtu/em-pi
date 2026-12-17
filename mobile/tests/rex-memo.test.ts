import { afterEach, describe, expect, test } from "bun:test";
import { memo, resetMemo } from "../rex-memo.ts";

afterEach(resetMemo);

describe("one rex listing for every caller", () => {
  test("callers inside the window share one load, later ones load again", async () => {
    let loads = 0;
    const load = async () => ++loads;
    expect(await Promise.all([memo("k", 2000, 0, load), memo("k", 2000, 500, load)])).toEqual([1, 1]);
    expect(await memo("k", 2000, 1999, load)).toBe(1);
    expect(await memo("k", 2000, 2000, load)).toBe(2);
  });

  test("a load slower than the window is still shared while it runs", async () => {
    let loads = 0;
    let done!: () => void;
    const slow = () => new Promise<number>((r) => ((done = () => r(++loads)), void 0));
    const a = memo("k", 2000, 0, slow);
    const b = memo("k", 2000, 60_000, slow);
    done();
    expect(await Promise.all([a, b])).toEqual([1, 1]);
    expect(loads).toBe(1);
  });

  test("a failed load is not kept", async () => {
    await expect(memo("k", 2000, 0, async () => Promise.reject(new Error("down")))).rejects.toThrow("down");
    expect(await memo("k", 2000, 1, async () => 7)).toBe(7);
  });
});
