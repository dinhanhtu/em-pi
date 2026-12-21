import { expect, test } from "bun:test";
import { singleFlight } from "../single-flight.ts";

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
