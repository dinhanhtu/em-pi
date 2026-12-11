import { describe, expect, test } from "bun:test";
import { tmuxIsolationBlock } from "../extensions/guard-tmux.ts";

const inTmux = { TMUX: "/run/user/1000/tmux-1000/default,1234,0" };
const outside = {};

describe("tmux isolation guard", () => {
  test("TMUX_TMPDIR does not isolate inside tmux: kill-server is blocked (the incident)", () => {
    expect(tmuxIsolationBlock("export TMUX_TMPDIR=/tmp/pi-shot-tmux; tmux kill-server 2>/dev/null; sleep 1", inTmux)).toContain("real tmux server");
    expect(tmuxIsolationBlock("TMUX_TMPDIR=/tmp/x tmux kill-session -t payments", inTmux)).not.toBeNull();
    expect(tmuxIsolationBlock("export TMUX_TMPDIR=/tmp/x\ntmux new-session -d -s api 'sleep 9'", inTmux)).not.toBeNull();
  });

  test("a private socket, a cleared $TMUX, or running outside tmux is fine", () => {
    expect(tmuxIsolationBlock("tmux -L scratch kill-server", inTmux)).toBeNull();
    expect(tmuxIsolationBlock("tmux -S /tmp/s.sock kill-session -t a", inTmux)).toBeNull();
    expect(tmuxIsolationBlock("env -u TMUX TMUX_TMPDIR=/tmp/x tmux kill-server", inTmux)).toBeNull();
    expect(tmuxIsolationBlock("unset TMUX; export TMUX_TMPDIR=/tmp/x; tmux kill-server", inTmux)).toBeNull();
    expect(tmuxIsolationBlock("TMUX_TMPDIR=/tmp/x tmux kill-server", outside)).toBeNull();
  });

  test("kill-server / kill-session need an isolated socket even without TMUX_TMPDIR", () => {
    expect(tmuxIsolationBlock("tmux kill-server", outside)).not.toBeNull();
    expect(tmuxIsolationBlock("tmux kill-session -t 0", inTmux)).not.toBeNull();
  });

  test("ordinary tmux use is untouched", () => {
    for (const c of ["tmux ls", "tmux new-window -n logs", "tmux send-keys -t 0 ls Enter", "tmux capture-pane -p", "echo tmux kill-server is dangerous", "git status"])
      expect(tmuxIsolationBlock(c, inTmux)).toBeNull();
  });
});
