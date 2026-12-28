import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AutopilotLog, AutopilotStore } from "../autopilot.ts";
import type { AutopilotSettings } from "../autopilot-rules.ts";
import { skipsProject } from "../autopilot-rules.ts";
import { decideSuggestion, paneSuggestions } from "../autopilot-suggest.ts";
import { AutopilotWatch } from "../autopilot-watch.ts";

const ON: AutopilotSettings = { until: Date.now() + 3600_000, commit: true, choices: true, skip: [], wait: 2 };

describe("what autopilot sends of a suggested reply", () => {
  test("sends a plain go-ahead, and leaves what looks destructive or is switched off", () => {
    expect(decideSuggestion("Yes, do BE-012 and BE-013 next.", ON).kind).toBe("send");
    expect(decideSuggestion("Yes, run rm -rf build and continue.", ON).kind).toBe("leave");
    expect(decideSuggestion("Force push it: git push --force", ON).kind).toBe("leave");
    expect(decideSuggestion("Yes, do it.", { ...ON, choices: false }).kind).toBe("leave");
  });

  test("leaves a sign-off or a wait-for-me, but sends one that gives the agent work", () => {
    for (const text of ["Thanks, that's all for now. I'll message you when the Gemini key arrives.", "Thanks.", "Nothing else for now.", "I'll tell you when the build is ready."]) {
      expect(decideSuggestion(text, ON).kind).toBe("leave");
    }
    for (const text of ["Yes, do BE-012 and BE-013 next.", "Thanks, now run the tests.", "Yes, merge !8 first, then !9 once its pipeline is green."]) {
      expect(decideSuggestion(text, ON).kind).toBe("send");
    }
  });

  test("a project is skipped by its folder name, not by a routine of the same name", () => {
    expect(skipsProject({ skip: ["project:phisio"] }, "/home/u/phisio")).toBe(true);
    expect(skipsProject({ skip: ["phisio"] }, "/home/u/phisio")).toBe(false);
  });

  test("a commit-and-push suggestion needs the commit switch", () => {
    expect(decideSuggestion("Yes, commit and push.", ON).kind).toBe("send");
    expect(decideSuggestion("Yes, commit and push.", { ...ON, commit: false }).kind).toBe("leave");
  });
});

describe("the suggestion watch", () => {
  const rig = (panes: () => { paneId: string; cwd: string; busy: boolean; ghost: string | null }[]) => {
    const d = mkdtempSync(join(tmpdir(), "aps-"));
    const store = new AutopilotStore(join(d, "a.json"));
    const log = new AutopilotLog(join(d, "l.jsonl"));
    let now = Date.now();
    const watch = new AutopilotWatch(store, log, () => join(d, "none"), () => now);
    store.set({ minutes: 60 }, now);
    const sent: [string, string][] = [];
    const run = paneSuggestions({ snapshot: async () => panes(), send: async (id, t) => (sent.push([id, t]), { ok: true }) });
    return { watch, store, log, sent, run, tick: (ms: number) => void (now += ms) };
  };

  test("waits for you first, then sends it once, and logs it", async () => {
    const r = rig(() => [{ paneId: "%1", cwd: "/p/em-pi", busy: false, ghost: "Yes, do BE-012 next." }]);
    await r.run(r.watch);
    expect(r.sent).toEqual([]);
    r.tick(2 * 60_000);
    await r.run(r.watch);
    await r.run(r.watch);
    expect(r.sent).toEqual([["%1", "Yes, do BE-012 next."]]);
    expect(r.log.recent(5)).toMatchObject([{ source: "pane", id: "%1", action: "answered", answer: "Yes, do BE-012 next." }]);
  });

  test("the same suggestion offered again after the pane worked is sent again", async () => {
    let busy = false;
    const r = rig(() => [{ paneId: "%1", cwd: "/p/em-pi", busy, ghost: "Port the next feature, then commit and push." }]);
    await r.run(r.watch);
    r.tick(2 * 60_000);
    await r.run(r.watch);
    expect(r.sent).toHaveLength(1);
    busy = true;
    await r.run(r.watch);
    busy = false;
    await r.run(r.watch);
    r.tick(2 * 60_000);
    await r.run(r.watch);
    expect(r.sent).toHaveLength(2);
  });

  test("does not send to a busy pane, or one whose suggestion went away during the wait", async () => {
    let ghost: string | null = "Yes, go on.";
    const r = rig(() => [{ paneId: "%1", cwd: "/p/em-pi", busy: false, ghost }, { paneId: "%2", cwd: "/p/em-pi", busy: true, ghost: "Yes." }]);
    await r.run(r.watch);
    r.tick(2 * 60_000);
    ghost = null;
    await r.run(r.watch);
    expect(r.sent).toEqual([]);
  });

  test("a project you told it to leave is never sent to, and is logged once", async () => {
    const r = rig(() => [{ paneId: "%1", cwd: "/home/u/phisio", busy: false, ghost: "Yes, go on." }, { paneId: "%2", cwd: "/home/u/em-pi", busy: false, ghost: "Yes, go on." }]);
    r.store.set({ skip: ["project:phisio"] });
    await r.run(r.watch);
    r.tick(2 * 60_000);
    await r.run(r.watch);
    await r.run(r.watch);
    expect(r.sent).toEqual([["%2", "Yes, go on."]]);
    expect(r.log.recent(5).filter((e) => e.action === "left")).toMatchObject([{ id: "%1", why: expect.stringContaining("leave this project") }]);
  });

  test("a risky suggestion is left, logged once", async () => {
    const r = rig(() => [{ paneId: "%1", cwd: "/p/em-pi", busy: false, ghost: "Yes, git reset --hard and retry." }]);
    await r.run(r.watch);
    r.tick(2 * 60_000);
    await r.run(r.watch);
    await r.run(r.watch);
    expect(r.sent).toEqual([]);
    expect(r.log.recent(5)).toMatchObject([{ action: "left" }]);
  });
});
