import { describe, expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AutopilotLog, AutopilotStore } from "../autopilot.ts";
import type { AutopilotSettings } from "../autopilot-rules.ts";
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

  test("a commit-and-push suggestion needs the commit switch", () => {
    expect(decideSuggestion("Yes, commit and push.", ON).kind).toBe("send");
    expect(decideSuggestion("Yes, commit and push.", { ...ON, commit: false }).kind).toBe("leave");
  });
});

describe("the suggestion watch", () => {
  const rig = (panes: () => { paneId: string; busy: boolean; ghost: string | null }[]) => {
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
    const r = rig(() => [{ paneId: "%1", busy: false, ghost: "Yes, do BE-012 next." }]);
    await r.run(r.watch);
    expect(r.sent).toEqual([]);
    r.tick(2 * 60_000);
    await r.run(r.watch);
    await r.run(r.watch);
    expect(r.sent).toEqual([["%1", "Yes, do BE-012 next."]]);
    expect(r.log.recent(5)).toMatchObject([{ source: "pane", id: "%1", action: "answered", answer: "Yes, do BE-012 next." }]);
  });

  test("does not send to a busy pane, or one whose suggestion went away during the wait", async () => {
    let ghost: string | null = "Yes, go on.";
    const r = rig(() => [{ paneId: "%1", busy: false, ghost }, { paneId: "%2", busy: true, ghost: "Yes." }]);
    await r.run(r.watch);
    r.tick(2 * 60_000);
    ghost = null;
    await r.run(r.watch);
    expect(r.sent).toEqual([]);
  });

  test("a risky suggestion is left, logged once", async () => {
    const r = rig(() => [{ paneId: "%1", busy: false, ghost: "Yes, git reset --hard and retry." }]);
    await r.run(r.watch);
    r.tick(2 * 60_000);
    await r.run(r.watch);
    await r.run(r.watch);
    expect(r.sent).toEqual([]);
    expect(r.log.recent(5)).toMatchObject([{ action: "left" }]);
  });
});
