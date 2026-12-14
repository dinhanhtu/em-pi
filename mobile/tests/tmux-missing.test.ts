import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { handleApi, type ApiContext } from "../routes.ts";
import { resetBackend } from "../panes.ts";
import { resetTmuxStatus, tmuxStatus } from "../tmux-check.ts";

const ctx = { token: "t" } as ApiContext;
const call = (method: string, path: string) => handleApi(new Request(`http://x${path}`, { method, headers: { authorization: "Bearer t" } }), new URL(`http://x${path}`), ctx);

const savedPath = process.env.PATH;
beforeEach(() => resetTmuxStatus());
afterEach(() => {
  process.env.PATH = savedPath;
  resetTmuxStatus();
  resetBackend(); // the pane backend is chosen once per process: do not hand the next file this file's answer
});

describe("tmuxStatus", () => {
  const which = (found: boolean) => (name: string) => (found && name === "tmux" ? "/usr/bin/tmux" : null);

  test("present: available, with no hint", () => {
    expect(tmuxStatus(which(true), "linux", 1000)).toEqual({ available: true });
  });

  test("missing: unavailable, and the hint names the host's own installer", () => {
    expect(tmuxStatus(which(false), "linux", 1000)).toMatchObject({ available: false, hint: expect.stringContaining("apt install tmux") });
    resetTmuxStatus();
    expect(tmuxStatus(which(false), "darwin", 1000)).toMatchObject({ hint: expect.stringContaining("brew install tmux") });
    resetTmuxStatus();
    expect(tmuxStatus(which(false), "win32", 1000)).toMatchObject({ hint: expect.stringContaining("WSL2") });
    resetTmuxStatus();
    expect(tmuxStatus(which(false), "freebsd", 1000)).toMatchObject({ hint: expect.stringContaining("Install tmux") });
  });

  test("the answer is cached for 30 s, so the 60 s system poll re-checks at most every other time", () => {
    let calls = 0;
    const counted = (found: boolean) => (name: string) => (calls++, found && name === "tmux" ? "/x/tmux" : null);
    tmuxStatus(counted(true), "linux", 1000);
    tmuxStatus(counted(true), "linux", 30_999);
    expect(calls).toBe(1);
    tmuxStatus(counted(true), "linux", 31_000);
    expect(calls).toBe(2);
  });

  test("a clock that goes backwards is not served the old answer forever", () => {
    let calls = 0;
    const counted = () => (name: string) => (calls++, name === "tmux" ? null : null);
    tmuxStatus(counted(), "linux", 1_000_000);
    tmuxStatus(counted(), "linux", 1);
    expect(calls).toBe(2);
  });
});

describe("a host without tmux", () => {
  beforeEach(() => {
    process.env.PATH = "/nonexistent";
    resetTmuxStatus();
  });

  test("a pane action reaches the in-process backend instead of the install line, so panes still work", async () => {
    const res = (await call("POST", "/api/panes/%251/close"))!;
    expect(res.status).toBe(404); // no such pane here, not "tmux is missing"
    expect(((await res.json()) as { error: string }).error).toContain("Pane no longer exists");
  });

  test("the system poll says panes run in this process, and keeps the install line for the browser terminal", async () => {
    const body = (await (await call("GET", "/api/system"))!.json()) as { tmux: { available: boolean; hint?: string }; panes: { backend: string } };
    expect(body.panes.backend).toBe("pty");
    expect(body.tmux.available).toBe(false);
    expect(body.tmux.hint).toContain("Install it");
  });
});