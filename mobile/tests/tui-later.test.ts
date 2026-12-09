import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { laterKey, startLater, whenOf } from "../tui/later.ts";
import { renderApp } from "../tui/render.ts";

const NOW = new Date(2026, 11, 8, 14, 0, 0).getTime();
const pane = (): Pane => ({ paneId: "%1", target: "0:1.1", session: "0", windowName: "w", command: "node", cwd: "/work/em-pi", focused: false, isOmp: true, agent: "omp", nested: false, busy: false, status: "idle", lastChange: Date.now() }) as Pane;

describe("when a message for later goes out", () => {
  test("nothing or idle is as soon as the agent is idle; minutes, hours and a clock time are a moment", () => {
    expect(whenOf("", NOW)).toBeUndefined();
    expect(whenOf(" Idle ", NOW)).toBeUndefined();
    expect(whenOf("30m", NOW)).toBe(NOW + 30 * 60_000);
    expect(whenOf("2h", NOW)).toBe(NOW + 120 * 60_000);
    expect(whenOf("16:30", NOW)).toBe(new Date(2026, 11, 8, 16, 30).getTime());
    expect(whenOf("9:05", NOW)).toBe(new Date(2026, 11, 9, 9, 5).getTime()); // already past today: tomorrow
  });

  test("a time that is no time, a span of nothing and one beyond eight days are refused", () => {
    for (const bad of ["soon", "0m", "25:00", "9999h", "12", "3 days"]) expect(whenOf(bad, NOW)).toBeNull();
    expect(whenOf("192h", NOW)).toBe(NOW + 192 * 3_600_000);
  });
});

describe("the Later prompt", () => {
  const typeIn = (l: ReturnType<typeof startLater>, s: string) => [...s].forEach((ch) => laterKey(l, ch, NOW));

  test("the message comes first, then the time; an empty message, or Esc, cancels", () => {
    const l = startLater();
    typeIn(l, "run tests");
    expect(laterKey(l, "enter", NOW)).toBe("typing");
    typeIn(l, "30m");
    expect(laterKey(l, "enter", NOW)).toEqual({ text: "run tests", at: NOW + 30 * 60_000 });
    expect(laterKey(startLater(), "enter", NOW)).toBe("cancel");
    expect(laterKey(startLater(), "esc", NOW)).toBe("cancel");
  });

  test("startLater can prefill message text and clock schedule for editing", () => {
    const l = startLater("fix typo", "15:30");
    expect(laterKey(l, "enter", NOW)).toBe("typing");
    expect(laterKey(l, "enter", NOW)).toEqual({ text: "fix typo", at: new Date(2026, 11, 8, 15, 30).getTime() });
  });

  test("a time that is not understood keeps the prompt open to be corrected", () => {
    const l = startLater();
    typeIn(l, "go");
    laterKey(l, "enter", NOW);
    typeIn(l, "soon");
    expect(laterKey(l, "enter", NOW)).toBe("bad");
    for (let i = 0; i < 4; i++) laterKey(l, "backspace", NOW);
    expect(laterKey(l, "enter", NOW)).toEqual({ text: "go", at: undefined });
  });
});

describe("Later in an open pane", () => {
  const calls: { path: string; body?: unknown }[] = [];
  const make = () => {
    const api = new Api("http://x", null);
    const routes: Record<string, unknown> = { "/api/panes": [pane()], "/api/gates": { gates: [] }, "/api/routines": { runs: [] }, "/api/panes/%251/screen": { lines: "hello" } };
    api.get = (async (path: string) => routes[path.split("?")[0]!] ?? { ok: true }) as typeof api.get;
    api.post = (async (path: string, body?: unknown) => (calls.push({ path, body }), { ok: true })) as typeof api.post;
    return new App(api, () => ({ w: 80, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };

  test("l asks for the message and the time, shows the prompt, and queues it for the pane; typed text is not sent as a line", async () => {
    calls.length = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", "l", "g", "o", "enter");
    expect(renderApp(app).join("\n")).toContain("When (Enter: when idle");
    await press(app, "2", "h", "enter");
    expect(calls).toEqual([{ path: "/api/panes/%251/queue", body: { text: "go", at: expect.any(Number) } }]);
    expect(app.toast?.text).toContain("Queued for");
    await press(app, "l", "x", "enter", "enter");
    expect(calls[1]).toEqual({ path: "/api/panes/%251/queue", body: { text: "x" } });
    expect(app.toast?.text).toBe("Queued: sent when the agent is idle.");
    expect(calls.some((c) => c.path.endsWith("/send"))).toBe(false);
  });

  test("Esc drops it without queueing, and a bad time says so and keeps the prompt", async () => {
    calls.length = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", "l", "a", "esc");
    expect(calls).toEqual([]);
    await press(app, "l", "a", "enter", "z", "enter");
    expect(app.toast?.bad).toBe(true);
    expect(calls).toEqual([]);
    expect(app.mode).toMatchObject({ k: "pane", later: { stage: "when" } });
  });
});
