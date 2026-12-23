import { describe, expect, test } from "bun:test";
import type { Pin } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { pinPath, pinsKey, shownPins, startPins } from "../tui/pins.ts";
import { renderApp } from "../tui/render.ts";

const pin = (id: string, at: number, over: Partial<Pin> = {}): Pin => ({ session: "s1", id, at, ts: "", kind: "user", snippet: `snippet ${id}`, project: "em-pi", title: "Fix the cache", pinnedAt: at, ...over });
const pins = [pin("a", 12), pin("b", 20, { kind: "assistant", project: "other", title: "", session: "s2", snippet: "the key\nlacked the project" })];

describe("the Pinned list of the text client", () => {
  const calls: string[] = [];
  const make = (list: Pin[] = pins) => {
    const api = new Api("http://x", null);
    api.get = (async (path: string) => {
      calls.push(path);
      if (path === "/api/pins?all=1") return { ok: true, pins: list };
      if (path.startsWith("/api/sessions/")) return { entries: [{ id: "a", at: 12, ts: "", kind: "user", text: "snippet a" }], cursor: 12 };
      return path === "/api/panes" ? [] : { ok: true, gates: [], runs: [], sessions: [] };
    }) as typeof api.get;
    api.post = (async () => ({ ok: true })) as typeof api.post;
    const app = new App(api, () => ({ w: 100, h: 20 }), () => {});
    app.tab = "sessions";
    return app;
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };
  const screen = (app: App) => renderApp(app).join("\n").replace(/\x1b\[[0-9;]*m/g, "");

  test("a pin is read from its own message in its own session, as the phone opens it", () => {
    expect(pinPath(pins[1]!)).toBe("/api/sessions/s2?after=20&limit=40");
  });

  test("the filter uses the phone's words, and Esc empties them before it leaves", () => {
    const s = startPins(pins);
    expect(pinsKey(s, "/")).toBeNull();
    for (const c of "agent other") pinsKey(s, c);
    pinsKey(s, "enter");
    expect(shownPins(s).map((p) => p.id)).toEqual(["b"]);
    expect(pinsKey(s, "esc")).toBeNull();
    expect(shownPins(s)).toHaveLength(2);
    expect(pinsKey(s, "esc")).toBe("back");
  });

  test("Enter on a filter that matches nothing opens nothing", () => {
    const s = startPins(pins);
    pinsKey(s, "/");
    for (const c of "zzz") pinsKey(s, c);
    pinsKey(s, "enter");
    expect(pinsKey(s, "enter")).toBeNull();
  });

  test("P on Sessions lists every pin with its project, title and snippet on one line each", async () => {
    calls.length = 0;
    const app = make();
    await press(app, "P");
    expect(app.mode.k).toBe("pins");
    const text = screen(app);
    expect(text).toContain("em-pi · Fix the cache · You");
    expect(text).toContain("other · Agent");
    expect(text).toContain("the key lacked the project");
  });

  test("Enter reads the chosen pin's session from that message, and q returns to the same list", async () => {
    calls.length = 0;
    const app = make();
    await press(app, "P", "down", "enter");
    expect(calls.at(-1)).toBe("/api/sessions/s2?after=20&limit=40");
    expect(app.mode.k).toBe("read");
    await press(app, "q");
    expect(app.mode.k).toBe("pins");
    expect(screen(app)).toContain("the key lacked the project");
    await press(app, "q");
    expect(app.mode.k).toBe("list");
  });

  test("with nothing pinned it says where pins are made", async () => {
    const app = make([]);
    await press(app, "P");
    expect(screen(app)).toContain("Nothing pinned yet");
  });
});
