import { describe, expect, test } from "bun:test";
import { pickProcess } from "../pty-jobs.ts";

const p = (pid: number, ppid: number, comm: string) => ({ pid, ppid, comm });

describe("which process a pty pane reports", () => {
  test("the agent itself, not the helper it starts below it", () => {
    // omp runs `em` as its child: reporting the deepest would name the helper instead of the agent the user ran.
    expect(pickProcess([p(1, 0, "bash"), p(2, 1, "omp"), p(3, 2, "em")], 1)).toBe(2);
  });

  test("the shallowest agent when a wrapper sits above another one", () => {
    expect(pickProcess([p(1, 0, "bash"), p(2, 1, "sh"), p(3, 2, "omp"), p(4, 3, "claude")], 1)).toBe(3);
  });

  test("the deepest process when no agent runs", () => {
    expect(pickProcess([p(1, 0, "bash"), p(2, 1, "sh"), p(3, 2, "sleep")], 1)).toBe(3);
    expect(pickProcess([p(1, 0, "bash")], 1)).toBe(1);
  });

  test("the agent names are the ones the app launches, plus any it is told about", () => {
    const procs = [p(1, 0, "bash"), p(2, 1, "wrap"), p(3, 2, "mine")];
    expect(pickProcess(procs, 1, ["mine"])).toBe(3);
    expect(pickProcess(procs, 1, ["other"])).toBe(3);
  });
});