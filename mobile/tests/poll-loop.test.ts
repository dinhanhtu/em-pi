import { describe, expect, test } from "bun:test";
import { pollLoop, type PollSteps } from "../web/src/pollLoop.ts";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function steps(read: () => Promise<string>, over: Partial<PollSteps<string>> = {}): PollSteps<string> {
  return { read, visible: () => true, ms: 10, quiet: () => false, onData: () => {}, onError: () => {}, onGone: () => {}, onSettled: () => {}, ...over };
}

describe("pollLoop", () => {
  test("a loop stopped while its read is in flight does not poll again", async () => {
    let reads = 0;
    let release!: () => void;
    const slow = () => { reads++; return new Promise<string>((r) => { release = () => r("x"); }); };
    const stop = pollLoop(steps(slow));
    stop();
    // The next loop (the url changed) starts before the first read answers: it must not revive the first.
    const stopNext = pollLoop(steps(async () => "y", { ms: 1000 }));
    release();
    await wait(60);
    expect(reads).toBe(1);
    stopNext();
  });

  test("a gone answer ends the loop and is reported once", async () => {
    let reads = 0;
    let gone = 0;
    const stop = pollLoop(steps(async () => { reads++; throw new Error("404"); }, { gone: () => true, onGone: () => gone++ }));
    await wait(60);
    stop();
    expect([reads, gone]).toEqual([1, 1]);
  });

  test("a hidden page skips the read but keeps the timer", async () => {
    let reads = 0;
    let shown = false;
    const stop = pollLoop(steps(async () => { reads++; return "x"; }, { visible: () => shown }));
    await wait(35);
    expect(reads).toBe(0);
    shown = true;
    await wait(35);
    stop();
    expect(reads).toBeGreaterThan(0);
  });

  test("ms 0 reads once", async () => {
    let reads = 0;
    const stop = pollLoop(steps(async () => { reads++; return "x"; }, { ms: 0 }));
    await wait(40);
    stop();
    expect(reads).toBe(1);
  });
});
