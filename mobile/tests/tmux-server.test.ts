import { describe, expect, test } from "bun:test";
import { ensureServer, isStaleUnit, startCommand, type ServerDeps } from "../tmux-server.ts";

/** A tmux that is down until `start` is called, then takes `lag` checks to answer. */
function fake(opts: { up?: boolean; startOk?: boolean; lag?: number; never?: boolean } = {}) {
  const log: string[] = [];
  let up = opts.up ?? false;
  let lag = opts.lag ?? 0;
  const deps: ServerDeps = {
    clearStale: async () => {
      log.push("clear-stale");
    },
    running: async () => {
      log.push("running");
      if (!up && started && !opts.never && lag-- <= 0) up = true;
      return up;
    },
    start: async () => {
      log.push("start");
      started = true;
      return opts.startOk === false ? { ok: false, err: "Failed to connect to bus" } : { ok: true, err: "" };
    },
    sleep: async () => {
      log.push("sleep");
    },
  };
  let started = false;
  return { deps, log };
}

describe("a dead unit already holding the name", () => {
  test("systemd's refusals read as a stale unit; other failures do not", () => {
    expect(isStaleUnit("Failed to start transient service unit: Unit em-pi-tmux.service was already loaded or has a fragment file.")).toBe(true);
    expect(isStaleUnit("Unit em-pi-tmux.service already exists.")).toBe(true);
    expect(isStaleUnit("Failed to connect to bus: No such file or directory")).toBe(false);
    expect(isStaleUnit("")).toBe(false);
  });
});

describe("a tmux server for agents opened from the phone", () => {
  test("a running server is left alone", async () => {
    const f = fake({ up: true });
    expect(await ensureServer(f.deps)).toEqual({ ok: true, started: false });
    expect(f.log).toEqual(["running"]);
  });

  test("with none running it starts one and waits until it answers", async () => {
    const f = fake({ lag: 2 });
    expect(await ensureServer(f.deps)).toEqual({ ok: true, started: true });
    expect(f.log.filter((x) => x === "start")).toHaveLength(1);
    expect(f.log.filter((x) => x === "sleep")).toHaveLength(2);
  });

  test("a start that fails says why and does not wait", async () => {
    const g = fake({ startOk: false });
    expect(await ensureServer(g.deps)).toEqual({ ok: false, error: "Could not start tmux: Failed to connect to bus" });
    expect(g.log.slice(0, 2)).toEqual(["running", "clear-stale"]);
    expect(g.log).not.toContain("sleep");
  });

  test("a server that never answers gives up", async () => {
    expect(await ensureServer(fake({ never: true }).deps, 300)).toEqual({ ok: false, error: "tmux did not come up." });
  });

  test("the server is started in a unit of its own, foreground, in the socket directory the dashboard uses", () => {
    expect(startCommand("/bin/tmux", "/run/user/1000")).toEqual([
      "systemd-run", "--user", "--collect", "--quiet", "--unit=em-pi-tmux",
      "--description=em-pi headless tmux server: agents started from the phone",
      "-E", "TMUX_TMPDIR=/run/user/1000", "/bin/tmux", "-D",
    ]);
    expect(startCommand("/bin/tmux", undefined, "x")).not.toContain("-E");
    expect(startCommand("/bin/tmux", undefined, "x")).toContain("--unit=x");
  });
});
