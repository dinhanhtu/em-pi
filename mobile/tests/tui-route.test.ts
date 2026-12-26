import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { routeAsk, routeConfirm, routeDecline, routeHealth, routeKey, routeLines, startRoute, type RouteCard, type RouteState } from "../tui/route.ts";
import type { Proposal } from "../web/src/routerLogic.ts";

const proposal = (over: Partial<Proposal> = {}): Proposal => ({
  state: "proposed",
  reason: null,
  tookMs: 900,
  label: "Send to voice-os",
  id: "r1",
  execPane: null,
  danger: "safe",
  decision: { do: "forward", pane: "%1", skip: 1 },
  ...over,
});

interface Call {
  m: string;
  p: string;
  b?: unknown;
}

const fakeApi = (calls: Call[], replies: Record<string, unknown> = {}): Api =>
  ({
    get: async (p: string) => (calls.push({ m: "GET", p }), replies[p]),
    post: async (p: string, b: unknown) => (calls.push({ m: "POST", p, b }), replies[p] ?? { ok: true }),
  }) as unknown as Api;

describe("the route box keys", () => {
  test("typing feeds the box, Enter asks only with text", () => {
    const s = startRoute();
    for (const c of "ask voice-os") expect(routeKey(s, c)).toBe(null);
    expect(routeKey(s, "backspace")).toBe(null);
    expect(s.typed).toBe("ask voice-o");
    routeKey(s, "s");
    expect(routeKey(s, "enter")).toBe("ask");
    s.typed = "  ";
    expect(routeKey(s, "enter")).toBe(null);
    expect(routeKey(s, "esc")).toBe("back");
    s.typed = "text";
    expect(routeKey(s, "esc")).toBe(null);
    expect(s.typed).toBe("");
    expect(routeKey(s, "esc")).toBe("back");
  });
  test("on a proposal Enter confirms, x or Esc declines; a dead card just closes", () => {
    const card = (p: Proposal): RouteCard => ({ p, text: "ask voice-os to build" });
    const s: RouteState = { ...startRoute(), typed: null, card: card(proposal()) };
    expect(routeKey(s, "enter")).toBe("confirm");
    expect(routeKey(s, "x")).toBe("decline");
    expect(routeKey(s, "esc")).toBe("decline");
    s.busy = true;
    expect(routeKey(s, "enter")).toBe(null);
    s.busy = false;
    s.card = card(proposal({ state: "off", reason: "timeout" }));
    expect(routeKey(s, "enter")).toBe("back");
    s.card = null;
    expect(routeKey(s, "esc")).toBe("back");
  });
});

describe("asking and answering", () => {
  test("ask posts the text and keeps it for the decision's skip", async () => {
    const calls: Call[] = [];
    const card = await routeAsk(fakeApi(calls, { "/api/router": proposal() }), "ask voice-os to build");
    expect(calls).toEqual([{ m: "POST", p: "/api/router", b: { text: "ask voice-os to build" } }]);
    expect(card.text).toBe("ask voice-os to build");
  });
  test("declining closes the row with a null action", async () => {
    const calls: Call[] = [];
    await routeDecline(fakeApi(calls), { p: proposal(), text: "x" });
    expect(calls).toEqual([{ m: "POST", p: "/api/router/confirm", b: { id: "r1", action: null, edited: false } }]);
  });
  test("confirm closes the row, then sends through the pane's own route", async () => {
    const calls: Call[] = [];
    const api = fakeApi(calls, { "/api/panes": [{ paneId: "%1" }] });
    const out = await routeConfirm(api, { p: proposal(), text: "ask voice-os to build" });
    expect(calls.map((c) => `${c.m} ${c.p}`)).toEqual(["GET /api/panes", "POST /api/router/confirm", "POST /api/panes/%251/send"]);
    expect(calls[1]!.b).toEqual({ id: "r1", action: { do: "forward", pane: "%1", skip: 1 }, edited: false });
    expect(calls[2]!.b).toEqual({ text: "voice-os to build" });
    expect(out.note).toBe("Sent to the pane.");
  });
  test("a pane that vanished types nothing and closes no row", async () => {
    const calls: Call[] = [];
    const api = fakeApi(calls, { "/api/panes": [{ paneId: "%2" }] });
    const out = await routeConfirm(api, { p: proposal(), text: "ask voice-os to build" });
    expect(out.note).toBe("That pane is gone. Nothing was sent.");
    expect(calls.filter((c) => c.m === "POST")).toEqual([]);
  });
  test("a doc proposal reads through the holding pane's git route and lands there", async () => {
    const calls: Call[] = [];
    const api = fakeApi(calls, { "/api/panes": [{ paneId: "%1" }] });
    const p = proposal({ decision: { do: "show", doc: "docs/adr.md" }, execPane: "%1" });
    const out = await routeConfirm(api, { p, text: "open the adr doc" });
    expect(calls.map((c) => `${c.m} ${c.p}`)).toEqual(["GET /api/panes", "POST /api/router/confirm", "GET /api/panes/%251/git/doc?path=docs%2Fadr.md"]);
    expect(out).toEqual({ note: "Opened docs/adr.md.", openPane: "%1" });
  });
});

describe("the box inside the client", () => {
  const pane = { paneId: "%1", target: "0:1.1", session: "0", windowName: "w", command: "node", cwd: "/work/em-pi", focused: false, isOmp: true, agent: "omp", nested: false, busy: false, status: "idle", lastChange: Date.now() } as Pane;
  const make = (posts: { path: string; body: unknown }[]) => {
    const api = new Api("http://x", null);
    const gets: Record<string, () => unknown> = { "/api/panes": () => [pane], "/api/gates": () => ({ gates: [] }), "/api/routines": () => ({ runs: [] }) };
    api.get = (async (path: string) => gets[path.split("?")[0]!]?.() ?? { ok: true }) as typeof api.get;
    api.post = (async (path: string, body: unknown) => {
      posts.push({ path, body });
      if (path === "/api/router") return { ok: true, state: "proposed", reason: null, tookMs: 900, label: "Send to voice-os", id: "r1", execPane: null, danger: "safe", decision: { do: "forward", pane: "%1", skip: 1 } };
      return { ok: true };
    }) as typeof api.post;
    return new App(api, () => ({ w: 120, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(15));
  };

  test("R opens the box, Enter routes, Enter confirms and the pane gets the trimmed body", async () => {
    const posts: { path: string; body: unknown }[] = [];
    const app = make(posts);
    await press(app, "R");
    expect(app.mode.k).toBe("route");
    for (const c of "ask voice-os to build") await press(app, c);
    await press(app, "enter");
    expect(app.mode).toMatchObject({ k: "route", typed: null });
    await press(app, "enter");
    expect(app.mode.k).toBe("list");
    expect(posts.map((p) => p.path)).toEqual(["/api/router", "/api/router/confirm", "/api/panes/%251/send"]);
    expect(posts[2]!.body).toEqual({ text: "voice-os to build" });
  });
  test("x declines and closes without touching any pane", async () => {
    const posts: { path: string; body: unknown }[] = [];
    const app = make(posts);
    await press(app, "R");
    for (const c of "show doc README.md") await press(app, c);
    await press(app, "enter", "x");
    expect(app.mode.k).toBe("list");
    expect(posts.map((p) => p.path)).toEqual(["/api/router", "/api/router/confirm"]);
    expect(posts[1]!.body).toEqual({ id: "r1", action: null, edited: false });
  });
});

describe("the card rows", () => {
  test("a box explains itself; a proposal paints label and the trimmed body", () => {
    expect(routeLines(startRoute(), 40)[0]).toContain("steward");
    const s = { ...startRoute(), typed: null, card: { p: proposal(), text: "ask voice-os to build" } };
    const rows = routeLines(s, 40);
    expect(rows[0]).toContain("Send to voice-os");
    expect(rows[1]).toContain("voice-os to build");
    expect(rows.some((r) => r.includes("ask voice-os"))).toBe(false);
  });
  test("a dangerous call lists the exact route and args, a dead answer the reason", () => {
    const danger = proposal({ danger: "confirm", label: null, decision: { do: "call", tool: "POST /api/routines/x/run", args: { minutes: "240" } } });
    const rows = routeLines({ ...startRoute(), typed: null, card: { p: danger, text: "go" } }, 40);
    expect(rows.join("\n")).toContain("POST /api/routines/x/run");
    expect(rows.join("\n")).toContain("minutes=240");
    const dead = { ...startRoute(), typed: null, card: { p: proposal({ state: "off", reason: "timeout" as const }), text: "go" } };
    expect(routeLines(dead, 40).join(" ")).toContain("too long");
  });
});

describe("the router's health line", () => {
  test("is read from the status route and worded as on the phone", async () => {
    const up = { up: true, lastError: null, p50Ms: 310, lastAt: 1, rows: 42 };
    expect(await routeHealth(fakeApi([], { "/api/router/status": up }))).toBe("router up · p50 310 ms · 42 decisions collected");
    const down = { up: false, lastError: "connection refused", p50Ms: null, lastAt: 1, rows: 0 };
    expect(await routeHealth(fakeApi([], { "/api/router/status": down }))).toBe("router down (connection refused)");
  });
  test("an unanswered probe reads as down, and the line shows under the box's own", async () => {
    const api = { get: async () => { throw new Error("no answer"); } } as unknown as Api;
    const health = await routeHealth(api);
    expect(health).toBe("router down (unreachable)");
    const rows = routeLines({ ...startRoute(), health }, 60);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toContain("router down");
    expect(routeLines(startRoute(), 60)).toHaveLength(1);
  });
});
