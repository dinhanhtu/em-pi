import { describe, expect, test } from "bun:test";
import type { KnownRoutine, RoutineRun } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { holdAsk, holdLines } from "../tui/routine-hold.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const run = (over: Partial<RoutineRun> = {}): RoutineRun => ({ routine: "daily", key: "k1", status: "failed", manual: false, started: "2026-12-08T01:00:00Z", finished: null, error: "step build exited 1", steps: [], ...over }) as RoutineRun;
const held = (until: string | null = "2026-12-20T00:00:00"): KnownRoutine[] => [{ name: "daily", paused: { until } } as KnownRoutine];
const free: KnownRoutine[] = [{ name: "daily", paused: null } as KnownRoutine];

describe("holding a routine", () => {
  test("a pause is asked for the span chosen, and a routine already on hold is asked to resume whichever key was pressed", () => {
    expect(holdAsk(run(), free, "7d")).toMatchObject({ action: "pause", text: expect.stringContaining("for 1 week") });
    expect(holdAsk(run(), free, "1d")).toMatchObject({ action: "pause", text: expect.stringContaining("for 1 day") });
    expect(holdAsk(run(), held(), "7d").action).toBe("resume");
  });

  test("the streak note shows from two failures in a row and not for one, a live run or a held routine; a hold says until when", () => {
    expect(holdLines(run({ failedInRow: 3 }), free, 80).map(plain).join(" ")).toContain("The last 3 runs all failed.");
    expect(holdLines(run({ failedInRow: 1 }), free, 80)).toEqual([]);
    expect(holdLines(run({ failedInRow: 3, status: "running" }), free, 80)).toEqual([]);
    const line = holdLines(run({ failedInRow: 3 }), held(), 80).map(plain).join(" ");
    expect(line).toContain("daily is on hold until Dec 20");
    expect(line).not.toContain("all failed");
    expect(holdLines(undefined, free, 80)).toEqual([]);
  });
});

describe("P and p in the Inbox", () => {
  const calls: { path: string; body?: unknown }[] = [];
  const make = (known: KnownRoutine[]) => {
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => ({ "/api/panes": [], "/api/gates": { gates: [] }, "/api/routines": { runs: [run({ failedInRow: 4 })], known } } as Record<string, unknown>)[path.split("?")[0]!] ?? { ok: true }) as typeof api.get;
    api.post = (async (path: string, body?: unknown) => (calls.push({ path, body }), { ok: true })) as typeof api.post;
    return new App(api, () => ({ w: 100, h: 24 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };

  test("P asks, then pauses for a week; nothing is sent when it is declined", async () => {
    calls.length = 0;
    const app = make(free);
    await app.poll();
    await press(app, "2");
    expect(renderApp(app).map(plain).join("\n")).toContain("The last 4 runs all failed.");
    await press(app, "P");
    expect(renderApp(app).map(plain).join("\n")).toContain("Pause routine \"daily\" for 1 week?");
    await press(app, "n");
    expect(calls).toEqual([]);
    await press(app, "P", "y");
    expect(calls).toEqual([{ path: "/api/routines/daily/pause", body: { hold: "7d" } }]);
  });

  test("p pauses for a day, and on a held routine either key resumes it", async () => {
    calls.length = 0;
    const app = make(free);
    await app.poll();
    await press(app, "2", "p", "y");
    expect(calls).toEqual([{ path: "/api/routines/daily/pause", body: { hold: "1d" } }]);
    calls.length = 0;
    const on = make(held());
    await on.poll();
    await press(on, "2");
    expect(renderApp(on).map(plain).join("\n")).toContain("daily is on hold until");
    await press(on, "P", "y");
    expect(calls).toEqual([{ path: "/api/routines/daily/resume", body: {} }]);
  });
});
