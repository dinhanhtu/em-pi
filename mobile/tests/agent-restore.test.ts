import { afterAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AgentMemory, MAX_RESTORED, rememberable, resumeLine, restoreAgents, type RestoreDeps } from "../agent-restore.ts";

const dir = mkdtempSync(join(tmpdir(), "agent-restore-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function rig(over: Partial<RestoreDeps> = {}) {
  const typed: string[] = [];
  const opened: string[] = [];
  const logs: string[] = [];
  const deps: RestoreDeps = {
    exists: () => true,
    open: async (cwd) => (opened.push(cwd), `%${opened.length}`),
    atShell: async () => true,
    type: async (id, line) => void typed.push(`${id}: ${line}`),
    sleep: async () => {},
    log: (l) => void logs.push(l),
    ...over,
  };
  return { deps, typed, opened, logs };
}

describe("rememberable", () => {
  test("keeps launchable agents with a folder, once per agent and folder", () => {
    const panes = [
      { command: "omp", cwd: "/w/a" },
      { command: "omp", cwd: "/w/a" }, // would resume the same session twice
      { command: "claude", cwd: "/w/a" },
      { command: "zsh", cwd: "/w/b" },
      { command: "gemini", cwd: "/w/c" }, // no --continue launch line for it
      { command: "omp", cwd: "" },
    ];
    expect(rememberable(panes)).toEqual([
      { agent: "omp", cwd: "/w/a" },
      { agent: "claude", cwd: "/w/a" },
    ]);
  });
});

describe("restoreAgents", () => {
  const memory = { boot: "old", agents: [{ agent: "omp" as const, cwd: "/w/a" }, { agent: "claude" as const, cwd: "/w/b" }] };

  test("after a reboot opens each folder and types the resume line", async () => {
    const r = rig();
    expect(await restoreAgents(memory, "new", r.deps)).toBe(2);
    expect(r.opened).toEqual(["/w/a", "/w/b"]);
    expect(r.typed).toEqual([`%1: ${resumeLine("omp")}`, `%2: ${resumeLine("claude")}`]);
    expect(resumeLine("omp")).toBe("omp --approval-mode=yolo --continue");
  });

  test("in the same boot nothing is started: the agents are still running", async () => {
    const r = rig();
    expect(await restoreAgents(memory, "old", r.deps)).toBe(0);
    expect(await restoreAgents(null, "new", r.deps)).toBe(0);
    expect(r.opened).toEqual([]);
  });

  test("a folder that is gone or a pane that never reaches a shell is skipped without stopping the rest", async () => {
    const r = rig({ exists: (d) => d !== "/w/a" });
    expect(await restoreAgents(memory, "new", r.deps)).toBe(1);
    expect(r.typed).toEqual([`%1: ${resumeLine("claude")}`]);
    const stuck = rig({ atShell: async (id) => id !== "%1" });
    expect(await restoreAgents(memory, "new", stuck.deps)).toBe(1);
    expect(stuck.logs.some((l) => l.includes("no shell"))).toBe(true);
  });

  test("starts at most MAX_RESTORED and says how many were left", async () => {
    const many = { boot: "old", agents: Array.from({ length: MAX_RESTORED + 3 }, (_, i) => ({ agent: "omp" as const, cwd: `/w/p${i}` })) };
    const r = rig();
    expect(await restoreAgents(many, "new", r.deps)).toBe(MAX_RESTORED);
    expect(r.logs.some((l) => l.includes("3 more"))).toBe(true);
  });
});

describe("AgentMemory", () => {
  test("round-trips privately and drops rows that are not agents with an absolute folder", () => {
    const m = new AgentMemory(join(dir, "m.json"));
    m.write({ boot: "b", agents: [{ agent: "omp", cwd: "/w/a" }] });
    expect(m.read()).toEqual({ boot: "b", agents: [{ agent: "omp", cwd: "/w/a" }] });
    expect(statSync(join(dir, "m.json")).mode & 0o777).toBe(0o600);
    writeFileSync(join(dir, "bad.json"), JSON.stringify({ boot: "b", agents: [{ agent: "rm", cwd: "/x" }, { agent: "omp", cwd: "rel" }, { agent: "claude", cwd: "/ok" }] }));
    expect(new AgentMemory(join(dir, "bad.json")).read()?.agents).toEqual([{ agent: "claude", cwd: "/ok" }]);
    expect(new AgentMemory(join(dir, "none.json")).read()).toBeNull();
  });
});
