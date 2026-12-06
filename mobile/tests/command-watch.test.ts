import { describe, expect, test } from "bun:test";
import { CommandWatch, lastOutput, type CommandWatchDeps } from "../command-watch.ts";
import { PaneMuteStore } from "../pane-mutes.ts";
import type { PaneInfo } from "../tmux.ts";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const pane = (paneId: string, command: string, cwd = "/w/proj") => ({ paneId, command, cwd }) as PaneInfo;

function rig(first: PaneInfo[], watched: string[], screens: Record<string, string> = {}) {
  let panes = first;
  const left = new Set(watched);
  const sent: { title: string; body: string; paneId: string | null }[] = [];
  const deps: CommandWatchDeps = {
    panes: async () => panes,
    capture: async (id) => screens[id] ?? "",
    watching: () => [...left],
    take: (id) => left.delete(id),
  };
  return { left, sent, show: (p: PaneInfo[]) => void (panes = p), watch: new CommandWatch(async (p) => void sent.push({ title: p.title, body: p.body, paneId: p.paneId ?? null }), deps) };
}

describe("lastOutput", () => {
  test("is the last line before the prompt that came back, or the only line there is", () => {
    expect(lastOutput("make\nBuild OK in 12s\nme@box:~/proj$ ")).toBe("Build OK in 12s");
    expect(lastOutput("tests passed\n❯")).toBe("tests passed");
    expect(lastOutput("$")).toBe("$");
    expect(lastOutput("\n  \n")).toBe("");
  });
});

describe("a watched command", () => {
  test("is announced once, when the pane's program is a shell again, with what it last said", async () => {
    const r = rig([pane("%1", "make")], ["%1"], { "%1": "Build OK\n$" });
    await r.watch.tick();
    expect(r.sent).toEqual([]);
    expect(r.left.has("%1")).toBe(true);
    r.show([pane("%1", "bash")]);
    await r.watch.tick();
    await r.watch.tick();
    expect(r.sent).toEqual([{ title: "Command finished · proj", body: "Build OK", paneId: "%1" }]);
    expect(r.left.size).toBe(0);
  });

  test("an agent's watch is left to the agent's own finish detection, and a vanished pane drops its watch", async () => {
    const r = rig([pane("%1", "claude")], ["%1", "%9"]);
    await r.watch.tick();
    expect(r.sent).toEqual([]);
    expect([...r.left]).toEqual(["%1"]);
  });

  test("a program that is neither agent nor shell (an editor) is still running", async () => {
    const r = rig([pane("%2", "nvim")], ["%2"]);
    await r.watch.tick();
    expect(r.sent).toEqual([]);
  });
});

describe("watch list", () => {
  test("active() lists watches that have not run out", () => {
    const dir = mkdtempSync(join(tmpdir(), "cw-"));
    try {
      const s = new PaneMuteStore(join(dir, "w.json"));
      s.set("%1", 10, 0);
      s.set("%2", 1, 0);
      expect(s.active(30_000).sort()).toEqual(["%1", "%2"]);
      expect(s.active(90_000)).toEqual(["%1"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
