import { afterEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resetRexStatus } from "../rex.ts";
import { passwdShell, rexLive, rexOpen } from "../rex-open.ts";
import { hideRex } from "./no-rex.ts";

// rexInstalled() looks for a rex binary on PATH; a stub dir makes it present without touching the real rex.
const withRexOnPath = (): void => {
  const dir = mkdtempSync(join(tmpdir(), "rexbin-"));
  writeFileSync(join(dir, "rex"), "#!/bin/sh\n");
  chmodSync(join(dir, "rex"), 0o755);
  process.env.PATH = `${dir}:${process.env.PATH}`;
  resetRexStatus();
};
const path = process.env.PATH;
afterEach(() => {
  process.env.PATH = path;
  resetRexStatus();
});

const LIVE = JSON.stringify({ sessions: [{ session_id: "session:1", label: "amber-cove" }, { session_id: "session:2", label: "lively-atoll" }] });
const CREATED = JSON.stringify({ window_id: "window:1", block_ids: ["block:01a27801-20cd-71de-8309-7826249ba350"] });

describe("rexOpen", () => {
  test("opens an unfocused shell in the folder and returns the block's pane id", async () => {
    withRexOnPath();
    const calls: string[][] = [];
    const run = async (args: string[]) => (calls.push(args), args[0] === "ls" ? LIVE : CREATED);
    expect(await rexOpen("/home/u/proj", "proj", run, "/bin/fish")).toBe("rx:9ba350");
    // Two sessions are live, as after a restart that left a second one: rex would answer "ambiguous" without --session.
    expect(calls[1]).toEqual(["run", "--session", "amber-cove", "--interactive", "--cwd", "/home/u/proj", "--label", "proj", "--focus=false", "--json", "--", "/bin/fish"]);
  });

  test("starts rex with the folder as its first window when no session exists (after a reboot)", async () => {
    withRexOnPath();
    const started: string[][] = [];
    const made = JSON.stringify({ session_id: "s", initial_windows: [{ window_id: "w", block_ids: ["block:01a27801-20cd-71de-8309-7826249ba350"] }] });
    const none = async () => JSON.stringify({ sessions: [] });
    expect(await rexOpen("/x", "x", none, "sh", async (a) => (started.push(a), made))).toBe("rx:9ba350");
    expect(started[0]).toEqual(["new", "--json", "--interactive", "--window", "x", "--cwd", "/x", "--", "sh"]);
    // A server that is down answers `ls` with an error; that is the same case.
    expect(await rexOpen("/x", "x", async () => null, "sh", async () => made)).toBe("rx:9ba350");
  });

  test("a busy server that times out the first ls is reused, not replaced by a new session", async () => {
    withRexOnPath();
    let asked = 0;
    const started: string[][] = [];
    const run = async (a: string[], timeout?: string) => {
      if (a[0] !== "ls") return CREATED;
      asked++;
      return timeout ? LIVE : null;
    };
    expect(await rexOpen("/x", "x", run, "sh", async (a) => (started.push(a), null))).toBe("rx:9ba350");
    expect(asked).toBe(2);
    expect(started).toEqual([]);
  });

  test("opens made together start one session, not one each", async () => {
    withRexOnPath();
    let sessions = 0;
    const made = JSON.stringify({ initial_windows: [{ block_ids: ["block:01a27801-20cd-71de-8309-7826249ba350"] }] });
    const run = async (a: string[]) => (a[0] === "ls" ? JSON.stringify({ sessions: sessions ? [{ label: "s" }] : [] }) : CREATED);
    const start = async () => (sessions++, made);
    await Promise.all([rexOpen("/a", "a", run, "sh", start), rexOpen("/b", "b", run, "sh", start)]);
    expect(sessions).toBe(1);
  });

  test("falls back to tmux (null) when rex cannot start", async () => {
    withRexOnPath();
    expect(await rexOpen("/x", "x", async () => null, "sh", async () => null)).toBeNull();
  });

  test("a failed run reads as not opened", async () => {
    withRexOnPath();
    expect(await rexOpen("/x", "x", async (a) => (a[0] === "ls" ? LIVE : null), "sh")).toBeNull();
  });
});

describe("rexLive", () => {
  test("true only when the binary is present and a session is running", async () => {
    withRexOnPath();
    expect(await rexLive(async (a) => (a[0] === "ls" ? LIVE : null))).toBe(true);
    expect(await rexLive(async () => JSON.stringify({ sessions: [] }))).toBe(false);
    expect(await rexLive(async () => null)).toBe(false);
    expect(await rexLive(async () => "not json")).toBe(false);
  });
  test("false with no rex on PATH, without calling run at all", async () => {
    const restore = hideRex(); // the dev host has rex, so take it off PATH to prove the installed check short-circuits
    try {
      let called = false;
      expect(await rexLive(async () => ((called = true), LIVE))).toBe(false);
      expect(called).toBe(false);
    } finally {
      restore();
    }
  });
});

describe("passwdShell", () => {
  const passwd = "root:x:0:0::/root:/bin/bash\ntravis:x:1000:100:T:/home/travis:/run/current-system/sw/bin/fish\nnobody:x:65534:65534::/var/empty:\n";
  test("reads the user's login shell and rejects an empty field", () => {
    expect(passwdShell(passwd, "travis")).toBe("/run/current-system/sw/bin/fish");
    expect(passwdShell(passwd, "nobody")).toBeNull();
    expect(passwdShell(passwd, "tra")).toBeNull();
  });
});
