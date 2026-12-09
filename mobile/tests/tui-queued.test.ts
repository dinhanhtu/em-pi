import { describe, expect, test } from "bun:test";
import type { Pane, Queued } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { queuedLines, queuedMove } from "../tui/queued.ts";
import { renderApp } from "../tui/render.ts";

const NOW = new Date(2026, 11, 8, 14, 0, 0).getTime();
const item = (id: string, text: string, ahead = 0, pictures?: number): Queued => ({ id, paneId: "%1", text, pictures, notBefore: NOW + ahead, createdAt: NOW });
const pane = (): Pane => ({ paneId: "%1", target: "0:1.1", session: "0", windowName: "w", command: "node", cwd: "/work/em-pi", focused: false, isOmp: true, agent: "omp", nested: false, busy: false, status: "idle", lastChange: Date.now() }) as Pane;

describe("the queued list", () => {
  test("each message says when it goes out, a long one is cut to the width, and an empty list says what to do", () => {
    const rows = queuedLines([item("a", "run the tests", 0), item("b", "x".repeat(200), 3_600_000, 2)], 1, 40, NOW);
    expect(rows[0]).toBe("  when idle \u00b7 run the tests");
    expect(rows[1]!.startsWith("\u203a at ")).toBe(true);
    expect(rows[1]).toContain("xxx");
    expect([...rows[1]!].length).toBe(40);
    expect(queuedLines([], 0, 40, NOW)[0]).toContain("Nothing is waiting");
  });

  test("the choice stays inside the list", () => {
    expect(queuedMove(0, 3, "up")).toBe(0);
    expect(queuedMove(0, 3, "j")).toBe(1);
    expect(queuedMove(2, 3, "down")).toBe(2);
    expect(queuedMove(0, 0, "down")).toBe(0);
    expect(queuedMove(1, 3, "x")).toBe(1);
  });
});

describe("Q in an open pane", () => {
  let waiting: Queued[] = [];
  const calls: { path: string; body?: unknown }[] = [];
  const make = () => {
    const api = new Api("http://x", "t");
    const routes: Record<string, () => unknown> = { "/api/panes": () => [pane()], "/api/gates": () => ({ gates: [] }), "/api/routines": () => ({ runs: [] }), "/api/panes/%251/screen": () => ({ lines: "hello" }), "/api/queued": () => ({ ok: true, items: waiting }) };
    api.get = (async (path: string) => routes[path.split("?")[0]!]?.() ?? { ok: true }) as typeof api.get;
    api.post = (async (path: string, body?: unknown) => {
      calls.push({ path, body });
      const m = /^\/api\/queued\/(\w+)\/cancel$/.exec(path);
      if (m) waiting = waiting.filter((q) => q.id !== m[1]);
      return { ok: true };
    }) as typeof api.post;
    return new App(api, () => ({ w: 80, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };

  test("lists what waits for the pane, x takes the chosen one back out, Esc returns to the pane", async () => {
    waiting = [item("a", "first"), item("b", "second", 60_000)];
    calls.length = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", "Q");
    const screen = renderApp(app).join("\n");
    expect(screen).toContain("first");
    expect(screen).toContain("second");
    await press(app, "down", "x");
    expect(calls).toEqual([{ path: "/api/queued/b/cancel", body: {} }]);
    expect(app.mode).toMatchObject({ k: "queued", sel: 0, items: [{ id: "a" }] });
    expect(app.toast?.text).toBe("Taken back out.");
    await press(app, "x");
    expect(app.mode).toMatchObject({ k: "queued", items: [] });
    await press(app, "esc");
    expect(app.mode).toMatchObject({ k: "pane", id: "%1" });
  });

  test("e edits the chosen queued item by canceling it and prefilling Later with its text and clock schedule", async () => {
    const future = Date.now() + 3_600_000;
    const d = new Date(future);
    const pad = (n: number) => String(n).padStart(2, "0");
    const expectedHhmm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    waiting = [{ id: "q1", paneId: "%1", text: "fix bug", notBefore: future, createdAt: Date.now() - 10_000 }];
    calls.length = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", "Q");
    expect(renderApp(app).join("\n")).toContain("e edit");
    await press(app, "e");
    expect(calls[0]).toEqual({ path: "/api/queued/q1/cancel", body: {} });
    expect(app.mode).toMatchObject({ k: "pane", id: "%1", later: { stage: "text", text: "fix bug", when: expectedHhmm } });
    await press(app, "!", "enter", "enter");
    expect(calls[1]).toEqual({ path: "/api/panes/%251/queue", body: { text: "fix bug!", at: expect.any(Number) } });
  });

  test("e confirms before dropping attached pictures and returns to the queued list when declined", async () => {
    waiting = [item("p1", "check screenshot", 0, 2)];
    calls.length = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", "Q", "e");
    expect(app.mode).toMatchObject({ k: "confirm" });
    expect(renderApp(app).join("\n")).toContain("2 attached pictures");
    await press(app, "n");
    expect(calls).toEqual([]);
    expect(app.mode).toMatchObject({ k: "queued", items: [{ id: "p1" }] });
    await press(app, "e", "y");
    expect(calls).toEqual([{ path: "/api/queued/p1/cancel", body: {} }]);
    expect(app.mode).toMatchObject({ k: "pane", id: "%1", later: { stage: "text", text: "check screenshot", when: "" } });
  });
});
