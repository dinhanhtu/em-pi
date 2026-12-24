import { expect, test } from "bun:test";
import { coalesce } from "../tui/coalesce.ts";

const slowJob = () => {
  let runs = 0;
  const releases: (() => void)[] = [];
  const run = coalesce(() => {
    runs++;
    return new Promise<void>((r) => releases.push(r));
  });
  return { run, runs: () => runs, release: () => releases.shift()!() };
};

test("timer ticks while a run is going start nothing", async () => {
  const j = slowJob();
  const first = j.run(true);
  j.run(true);
  j.run(true);
  expect(j.runs()).toBe(1);
  j.release();
  await first;
  expect(j.runs()).toBe(1);
});

test("a call during a run gets one more run after it, however many calls there were, and waits for it", async () => {
  const j = slowJob();
  const first = j.run(true);
  const a = j.run();
  const b = j.run();
  let done = false;
  void a.then(() => (done = true));
  j.release();
  await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
  expect(j.runs()).toBe(2);
  expect(done).toBe(false); // the rerun is still going
  j.release();
  await Promise.all([first, a, b]);
  expect(j.runs()).toBe(2);
});

test("after a run ends, the next call starts a fresh one", async () => {
  const j = slowJob();
  const p = j.run();
  j.release();
  await p;
  const q = j.run(true);
  expect(j.runs()).toBe(2);
  j.release();
  await q;
});
