import { describe, expect, test } from "bun:test";
import { isBusyError, whenIdle } from "../web/src/idleRetry.ts";

const busy = () => new Error("omp is working: try again when it is idle.");
const run = (fails: Error[], over: Partial<Parameters<typeof whenIdle>[1]> = {}) => {
  let calls = 0;
  let waited = 0;
  const result = whenIdle(async () => { if (calls++ < fails.length) throw fails[calls - 1]; }, { stopped: () => false, onWaiting: () => void waited++, wait: async () => {}, ...over });
  return { result, calls: () => calls, waited: () => waited };
};

describe("whenIdle", () => {
  test("goes at once when the agent is idle", async () => {
    const r = run([]);
    expect(await r.result).toBe("done");
    expect([r.calls(), r.waited()]).toEqual([1, 0]);
  });
  test("keeps trying through busy answers and goes when the run ends", async () => {
    const r = run([busy(), busy(), busy()]);
    expect(await r.result).toBe("done");
    expect([r.calls(), r.waited()]).toEqual([4, 3]);
  });
  test("any other error stops it at once, however many tries are left", async () => {
    const r = run([new Error("Pane no longer exists.")]);
    await expect(r.result).rejects.toThrow("no longer exists");
    expect(r.calls()).toBe(1);
  });
  test("a cancel between tries stops it without another request", async () => {
    let n = 0;
    const r = run([busy(), busy(), busy(), busy()], { stopped: () => n++ >= 2 });
    expect(await r.result).toBe("stopped");
    expect(r.calls()).toBe(2);
  });
  test("it gives up after the limit rather than waiting for ever", async () => {
    const r = run(Array(10).fill(null).map(busy), { tries: 3 });
    expect(await r.result).toBe("gave up");
    expect(r.calls()).toBe(4);
  });
  test("only the server's busy answer counts as busy", () => {
    expect(isBusyError(busy())).toBe(true);
    expect(isBusyError(new Error("omp did not answer. Is it at its prompt?"))).toBe(false);
    expect(isBusyError("try again when it is idle")).toBe(false);
  });
});
