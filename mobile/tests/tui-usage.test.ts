import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { TuiUsage } from "../tui/usage.ts";
import { where } from "../tui/usage-context.ts";
import type { UsageEvent } from "../usage.ts";

const pane = (): Pane =>
  ({ paneId: "rx:a1b2c3", agent: "omp", busy: false, status: "idle", ghost: null, name: null, cwd: "/w/em-pi", pinnedAt: null, watching: false }) as unknown as Pane;

function setup(on = true) {
  let t = 1_000_000;
  const sent: UsageEvent[][] = [];
  const usage = new TuiUsage(async (e) => void sent.push(e), () => t, on);
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [pane()] : path.includes("/screen") ? { lines: "hi" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async () => ({ ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
  app.usage = usage;
  usage.screen(where(app));
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(0), (t += 400));
  };
  const events = async () => (await usage.flush(), sent.flat().map((e) => `${e.k} ${e.l}`));
  return { app, usage, press, events, tick: (ms: number) => (t += ms) };
}

describe("the text client's usage log", () => {
  test("commands are named by screen and key; what is typed into a box is not", async () => {
    const { app, press, events } = setup();
    await app.poll();
    await press("/", "e", "m", "enter"); // filtering panes
    await press("enter"); // opens the pane
    await press("i", "h", "u", "n", "t", "e", "r", "2", "enter", "q"); // a message typed into the pane
    expect(await events()).toEqual([
      "view text client panes",
      "tap text client panes: /",
      "tap text client panes: enter",
      "dwell text client panes",
      "view text client pane",
      "tap text client pane: i",
      "tap text client pane: q",
      "dwell text client pane",
      "view text client panes",
    ]);
  });

  test("a run of keys that arrived in one write is a paste, not commands", async () => {
    const { app, usage, events } = setup();
    for (const k of ["d", "r", "o", "p"]) usage.key(k, where(app), true);
    expect(await events()).toEqual(["view text client panes"]);
  });

  test("three presses of one command in a second is a rage tap; moving through a list is not", async () => {
    const { app, usage, events, tick } = setup();
    for (const k of ["j", "j", "j", "j"]) (usage.key(k, where(app)), tick(100));
    for (const k of ["r", "r", "r"]) (usage.key(k, where(app)), tick(100));
    const out = await events();
    expect(out.filter((e) => e.startsWith("rage"))).toEqual(["rage text client panes: r"]);
  });

  test("deleting text is not a rage tap, and the pane's model, attach and saved-message boxes count as typing", async () => {
    const { app, usage, events, tick } = setup();
    for (let i = 0; i < 5; i++) (usage.key("backspace", where(app)), tick(100));
    await app.poll();
    app.mode = { k: "pane", id: "rx:a1b2c3", title: "t", lines: [], typing: null, from: 0, model: { text: "" } };
    expect(where(app).typing).toBe(true);
    app.mode = { k: "pane", id: "rx:a1b2c3", title: "t", lines: [], typing: null, from: 0, open: { where: "shell", agent: null, model: "" } };
    expect(where(app).typing).toBe(false); // choosing o/a/c is still a command
    app.mode = { k: "pane", id: "rx:a1b2c3", title: "t", lines: [], typing: null, from: 0, snipNew: { text: "", project: "p" } };
    expect(where(app).typing).toBe(true);
    expect((await events()).filter((e) => e.startsWith("rage"))).toEqual([]);
  });

  test("a visit's time stops counting 30 s after the last key", async () => {
    const { app, usage, press, events, tick } = setup();
    await app.poll();
    await press("enter"); // pane
    tick(3_600_000); // left open for an hour
    usage.screen({ screen: "panes", typing: false });
    const dwell = (usage as unknown as { queue: UsageEvent[] }).queue.find((e) => e.k === "dwell" && e.l.endsWith("pane"));
    expect(dwell?.ms).toBeLessThanOrEqual(31_000);
    expect(dwell?.ms).toBeGreaterThan(1000);
    await events();
  });

  test("a restart is one outage, a refused request is named once per route, and the answer in between closes it", async () => {
    const { usage, events } = setup();
    usage.request("GET", "/api/panes", 0, true);
    usage.request("GET", "/api/panes", 0, true);
    usage.request("GET", "/api/panes", 200, false);
    usage.request("GET", "/api/panes", 0, true);
    usage.request("GET", "/api/panes/%251/screen", 500, false);
    usage.request("GET", "/api/panes/%251/screen", 404, false); // expected: a pane that went away
    usage.request("GET", "/api/panes", 524, true);
    expect((await events()).filter((e) => e.startsWith("apifail"))).toEqual([
      "apifail text client dashboard unreachable (no answer)",
      "apifail text client dashboard unreachable (no answer)",
      "apifail text client GET /api/panes/:id/screen 500",
      "apifail text client GET /api/panes 524",
    ]);
  });

  test("after the client closes, the last key finishing adds no visit", async () => {
    const { usage, events } = setup();
    await usage.close();
    usage.screen({ screen: "stats", typing: false });
    expect(await events()).toEqual(["view text client panes"]);
  });

  test("a post that fails is dropped without an error, and batches stay within what the server takes", async () => {
    const calls: number[] = [];
    const usage = new TuiUsage(async (e) => (calls.push(e.length), Promise.reject(new Error("down"))), () => 1, true);
    for (let i = 0; i < 120; i++) usage.request("GET", `/api/x${i}`, 500, false);
    await usage.flush();
    expect(Math.max(...calls)).toBeLessThanOrEqual(50);
    await usage.flush();
    expect(calls.length).toBeGreaterThan(0);
  });

  test("with the log switched off nothing is queued", async () => {
    const { usage, events } = setup(false);
    usage.request("GET", "/api/panes", 500, false);
    expect(await events()).toEqual([]);
  });
});
