import { describe, expect, test } from "bun:test";
import { Api, ApiError } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";

describe("The server-wide alert settings in the text client", () => {
  const make = (refuse = false) => {
    let level = 10;
    let notify = { on: false, model: "ollama/qwen", focus: "failing tests" };
    let digest = { enabled: false, time: "18:00", tz: "UTC", budget: null as number | null, routineBudget: null as number | null };
    const calls: string[] = [];
    const api = new Api("http://x", null);
    api.get = (async (path: string) => {
      if (path === "/api/quota/level") return { ok: true, level, levels: [5, 10, 20, 30] };
      if (path === "/api/digest") return { ok: true, ...digest };
      if (path === "/api/steward-notify") return { ok: true, ...notify };
      return { ok: true, gates: [], runs: [], sessions: [] };
    }) as typeof api.get;
    api.post = (async (path: string, body?: Record<string, unknown>) => {
      calls.push(`${path} ${JSON.stringify(body ?? null)}`);
      if (refuse) throw new ApiError("Not a valid daily summary setting.");
      if (path === "/api/quota/level") level = body!.level as number;
      else if (path === "/api/digest/test") return { ok: true, sent: 0 };
      else if (path === "/api/steward-notify") return { ok: true, ...(notify = body as typeof notify) };
      else digest = { ...digest, ...(body as typeof digest) };
      return { ok: true, level, ...digest };
    }) as typeof api.post;
    return { app: new App(api, () => ({ w: 100, h: 24 }), () => {}), calls };
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };
  const screen = (app: App) => renderApp(app).join("\n").replace(/\x1b\[[0-9;]*m/g, "");

  test("W shows the quota level, and → moves to the next one and saves it", async () => {
    const { app, calls } = make();
    await press(app, "W");
    expect(screen(app)).toContain("10% left");
    await press(app, "right");
    expect(calls).toEqual(['/api/quota/level {"level":20}']);
    expect(screen(app)).toContain("20% left");
    await press(app, "left", "left", "left");
    expect(screen(app)).toContain("30% left"); // 20 -> 10 -> 5 -> 30: the first level wraps to the last
  });

  test("the summary switches on, its time is typed, and a limit is saved with the rest unchanged", async () => {
    const { app, calls } = make();
    await press(app, "W", "down", "enter");
    expect(calls.at(-1)).toBe('/api/digest {"enabled":true,"time":"18:00","tz":"UTC","budget":null,"routineBudget":null}');
    await press(app, "down", "enter", "backspace", "backspace", "backspace", "backspace", "backspace", "0", "7", ":", "3", "0", "enter");
    expect(calls.at(-1)).toContain('"time":"07:30"');
    await press(app, "down", "enter", "$", "1", "2", ".", "5", "enter");
    expect(calls.at(-1)).toContain('"budget":12.5');
    expect(calls.at(-1)).toContain('"time":"07:30"');
    await press(app, "enter", "backspace", "backspace", "backspace", "backspace", "enter");
    expect(calls.at(-1)).toContain('"budget":null');
  });

  test("the steward's-words switch keeps the model and focus the phone copied to the server", async () => {
    const { app, calls } = make();
    await press(app, "W", "down", "down", "down", "down", "down");
    expect(screen(app)).toMatch(/Notify in the steward's words\s+off/);
    await press(app, "enter");
    expect(calls).toEqual(['/api/steward-notify {"on":true,"model":"ollama/qwen","focus":"failing tests"}']);
    expect(screen(app)).toMatch(/steward's words\s+on\s+\(ollama\/qwen\)/);
    await press(app, "enter");
    expect(calls.at(-1)).toBe('/api/steward-notify {"on":false,"model":"ollama/qwen","focus":"failing tests"}');
  });

  test("a time that is not HH:MM is refused on the screen and nothing is sent", async () => {
    const { app, calls } = make();
    await press(app, "W", "down", "down", "enter", "backspace", "backspace", "x", "enter");
    expect(calls).toEqual([]);
    expect(screen(app)).toContain("The time is HH:MM");
  });

  test("a change the server refuses keeps the old value and says why", async () => {
    const { app } = make(true);
    await press(app, "W", "down", "enter");
    const text = screen(app);
    expect(text).toContain("Not a valid daily summary setting.");
    expect(text).toMatch(/Daily summary\s+off/);
  });
});
