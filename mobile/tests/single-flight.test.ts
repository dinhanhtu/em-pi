import { describe, expect, test } from "bun:test";
import { limiter, mapLimit, singleFlight } from "../single-flight.ts";

test("limiter runs at most `limit` calls at once, hands slots on in order, and survives a failure", async () => {
  const slot = limiter(2);
  let active = 0;
  let peak = 0;
  const order: number[] = [];
  const job = (n: number, ms: number, fail = false) =>
    slot(async () => {
      active++;
      peak = Math.max(peak, active);
      order.push(n);
      await new Promise((r) => setTimeout(r, ms));
      active--;
      if (fail) throw new Error("boom");
      return n;
    });
  const results = await Promise.allSettled([job(1, 20), job(2, 5, true), job(3, 5), job(4, 5), job(5, 5)]);
  expect(peak).toBe(2);
  expect(order).toEqual([1, 2, 3, 4, 5]);
  expect(results.map((r) => r.status)).toEqual(["fulfilled", "rejected", "fulfilled", "fulfilled", "fulfilled"]);
  expect(await job(6, 1)).toBe(6); // every slot came back
});

test("callers during a run share it; the next one after it starts a new run; a failure is not kept", async () => {
  let runs = 0;
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const get = singleFlight(async () => {
    const n = ++runs;
    if (n === 1) await gate;
    if (n === 3) throw new Error("rex down");
    return n;
  });
  const [a, b] = [get(), get()];
  release();
  expect(await Promise.all([a, b])).toEqual([1, 1]);
  expect(await get()).toBe(2);
  await expect(get()).rejects.toThrow("rex down");
  expect(await get()).toBe(4);
});

describe("mapLimit", () => {
  test("keeps the order of the items and never runs more than the limit at once", async () => {
    let running = 0;
    let peak = 0;
    const out = await mapLimit([30, 5, 20, 1, 10, 2], 3, async (ms) => {
      peak = Math.max(peak, ++running);
      await new Promise((r) => setTimeout(r, ms));
      running--;
      return ms * 2;
    });
    expect(out).toEqual([60, 10, 40, 2, 20, 4]);
    expect(peak).toBe(3);
  });

  test("an empty list resolves to an empty list", async () => {
    expect(await mapLimit([], 4, async (x: number) => x)).toEqual([]);
  });
});
