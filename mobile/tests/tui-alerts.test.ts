import { describe, expect, test } from "bun:test";
import type { AlertItem } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { alertTarget, alertsKey, shownAlerts, startAlerts } from "../tui/alerts.ts";
import { renderApp } from "../tui/render.ts";

const alert = (id: string, over: Partial<AlertItem> = {}): AlertItem => ({ id, at: Date.now() - 60_000, title: `Title ${id}`, body: `body of ${id}`, kind: "attention", paneId: null, view: null, held: false, ...over });
const alerts = [alert("a", { paneId: "%3" }), alert("b", { held: true, view: "inbox", title: "Question" }), alert("c", { muted: true, paneId: "%9", body: "build is green" })];

describe("Recent alerts in the text client", () => {
  const make = (list: AlertItem[] = alerts, post: Api["post"] = (async () => ({ ok: true })) as Api["post"]) => {
    const api = new Api("http://x", null);
    api.get = (async (path: string) => {
      if (path === "/api/alerts") return { ok: true, alerts: list };
      return path === "/api/panes" ? [{ paneId: "%3", cwd: "/w/em-pi", name: "main", agent: "omp", status: "idle" }] : { ok: true, gates: [], runs: [], sessions: [], lines: "hi" };
    }) as typeof api.get;
    api.post = post;
    return new App(api, () => ({ w: 100, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };
  const screen = (app: App) => renderApp(app).join("\n").replace(/\x1b\[[0-9;]*m/g, "");

  test("H keeps the alerts a snooze or a mute held back, and Esc undoes it before it leaves", () => {
    const s = startAlerts(alerts);
    alertsKey(s, "H");
    expect(shownAlerts(s).map((a) => a.id)).toEqual(["b", "c"]);
    expect(alertsKey(s, "esc")).toBeNull();
    expect(shownAlerts(s)).toHaveLength(3);
    expect(alertsKey(s, "esc")).toBe("back");
  });

  test("the filter finds an alert by its text", () => {
    const s = startAlerts(alerts);
    alertsKey(s, "/");
    for (const c of "green") alertsKey(s, c);
    alertsKey(s, "enter");
    expect(shownAlerts(s).map((a) => a.id)).toEqual(["c"]);
  });

  test("an alert opens its pane first, else the screen it names, else nothing", () => {
    expect(alertTarget(alerts[0]!)).toEqual({ pane: "%3" });
    expect(alertTarget(alerts[1]!)).toEqual({ tab: "inbox" });
    expect(alertTarget(alert("x"))).toBeNull();
  });

  test("! lists the alerts with the held ones marked, and Enter opens the pane of the one chosen", async () => {
    const app = make();
    await app.poll();
    await press(app, "!");
    const text = screen(app);
    expect(text).toContain("Title a");
    expect(text).toContain("held by snooze");
    expect(text).toContain("pane muted, not sent");
    await press(app, "enter");
    expect(app.mode.k).toBe("pane");
  });

  test("an alert about a pane that has closed says so and stays on the list", async () => {
    const app = make();
    await app.poll();
    await press(app, "!", "j", "j", "enter");
    expect(app.mode.k).toBe("list");
    expect(screen(app)).toContain("That pane has closed.");
  });

  test("an alert that names a screen switches to that tab", async () => {
    const app = make();
    await app.poll();
    await app.poll();
    await press(app, "!", "j", "enter");
    expect(app.mode.k).toBe("list");
    expect(app.tab).toBe("inbox");
  });

  test("x asks first and posts the clear only on y; n and an empty list send nothing", async () => {
    const posts: string[] = [];
    const app = make(alerts, (async (path: string) => (posts.push(path), { ok: true })) as Api["post"]);
    await app.poll();
    await press(app, "!", "x");
    expect(app.mode.k).toBe("confirm");
    expect(screen(app)).toContain("Clear the list of recent alerts?");
    await press(app, "n");
    expect(posts).toEqual([]);
    expect(screen(app)).toContain("Title a");
    await press(app, "x", "y");
    expect(posts).toEqual(["/api/alerts/clear"]);
    expect(screen(app)).toContain("Nothing has been sent this week.");
    await press(app, "x");
    expect(app.mode.k).toBe("alerts");
  });

  test("a clear the server refuses keeps the list", async () => {
    const app = make(alerts, (async () => {
      throw new Error("no write access");
    }) as Api["post"]);
    await app.poll();
    await press(app, "!", "x", "y");
    expect(screen(app)).toContain("Title a");
    expect(app.toast?.bad).toBe(true);
  });

  test("a week with nothing sent says so", async () => {
    const app = make([]);
    await press(app, "!");
    expect(screen(app)).toContain("Nothing has been sent this week.");
  });
});
