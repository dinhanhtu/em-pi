import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { snoozeEnd } from "../tui/snooze.ts";

describe("Snooze in the text client", () => {
  const calls: { path: string; body?: unknown }[] = [];
  const make = (until: number | null) => {
    calls.length = 0;
    const api = new Api("http://x", null);
    api.get = (async (path: string) => (path === "/api/snooze" ? { ok: true, until } : path === "/api/panes" ? [] : { ok: true, gates: [], runs: [] })) as typeof api.get;
    api.post = (async (path: string, body?: { minutes: number }) => {
      calls.push({ path, body });
      return { ok: true, until: Date.now() + (body?.minutes ?? 0) * 60_000 };
    }) as typeof api.post;
    return new App(api, () => ({ w: 100, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };
  const screen = (app: App) => renderApp(app).join("\n").replace(/\x1b\[[0-9;]*m/g, "");

  test("z snoozes for an hour and Z for four, and the header says until when", async () => {
    const app = make(null);
    await app.poll();
    expect(screen(app)).not.toContain("snoozed");
    await press(app, "z");
    expect(calls).toEqual([{ path: "/api/snooze", body: { minutes: 60 } }]);
    expect(screen(app)).toMatch(/Alerts snoozed until \d?\d:\d\d.* \(z lifts\)/);
    const four = make(null);
    await press(four, "Z");
    expect(calls).toEqual([{ path: "/api/snooze", body: { minutes: 240 } }]);
  });

  test("a snooze that runs, set from the phone, is lifted by either key and the header goes", async () => {
    const app = make(Date.now() + 3_600_000);
    await app.poll();
    expect(screen(app)).toContain("Alerts snoozed until");
    await press(app, "Z");
    expect(calls).toEqual([{ path: "/api/snooze", body: { minutes: 0 } }]);
    expect(app.snoozeUntil).toBeNull();
    expect(screen(app)).toContain("Alerts are back on.");
    expect(screen(app)).not.toContain("Alerts snoozed until");
  });

  test("autopilot and a snooze share the header row, and an ended snooze is not shown", async () => {
    const app = make(Date.now() + 3_600_000);
    await app.poll();
    app.autopilotUntil = Date.now() + 1000;
    const text = screen(app);
    expect(text).toContain("Autopilot on until");
    expect(text).toContain("Alerts snoozed until");
    expect(snoozeEnd({ until: Date.now() - 1 })).toBeNull();
    expect(snoozeEnd({ until: null })).toBeNull();
    expect(snoozeEnd(undefined)).toBeNull();
  });
});
