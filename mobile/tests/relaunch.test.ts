import { describe, expect, test } from "bun:test";
import { relaunchArgs } from "../relaunch.ts";

const original = ["--dangerously-skip-permissions", "--model", "opus", "--resume", "abc123", "--session-id=u-1", "-c", "fix the bug", "--add-dir", "/x"];

describe("what an agent is started with when replaced", () => {
  test("restart replays everything it was started with", () => {
    expect(relaunchArgs(original, "restart")).toEqual(original);
  });

  test("a new session keeps how the agent behaves but drops the session pick, the opening prompt and other flags", () => {
    expect(relaunchArgs(original, "new")).toEqual(["--dangerously-skip-permissions", "--model", "opus"]);
  });

  test("resume does the same and continues the last session", () => {
    expect(relaunchArgs(original, "resume")).toEqual(["--dangerously-skip-permissions", "--model", "opus", "--continue"]);
  });

  test("both spellings of a valued flag are kept, and a flag with no value does not swallow the next flag", () => {
    expect(relaunchArgs(["--approval-mode=yolo", "--profile", "--model", "m"], "new")).toEqual(["--approval-mode=yolo", "--profile", "--model", "m"]);
  });

  test("no arguments: a new session is bare, resume is only --continue", () => {
    expect(relaunchArgs([], "new")).toEqual([]);
    expect(relaunchArgs([], "resume")).toEqual(["--continue"]);
  });
});
