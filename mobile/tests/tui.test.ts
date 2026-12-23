import { describe, expect, test } from "bun:test";
import type { GateItem, Pane, RoutineRun } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { answerOf, openForm, toggle } from "../tui/gate-form.ts";
import { renderApp } from "../tui/render.ts";
import { Screen, clip, frame, pad, parseKeys, visible, wrap } from "../tui/term.ts";
import { windowStart } from "../tui/views.ts";

const gate = (over: Partial<GateItem> = {}): GateItem => ({ id: "g1", routine: "r", run: "k", step: "s", title: "Which?", body: "b", options: [{ id: "a", label: "A" }, { id: "b", label: "B" }], multi: false, min: 1, created: new Date().toISOString(), expires: null, status: "open", answer: null, ...over });
const pane = (over: Partial<Pane> = {}): Pane => ({ paneId: "%1", target: "0:1.1", session: "0", windowName: "w", command: "node", cwd: "/work/em-pi", focused: false, isOmp: true, agent: "omp", nested: false, busy: false, status: "idle", lastChange: Date.now(), ...over }) as Pane;

describe("keys and text fitting", () => {
  test("named keys, control keys and characters come out as names", () => {
    expect(parseKeys("\x1b[A\x1b[B\r\x1b\t\x7f\x03q é")).toEqual(["up", "down", "enter", "esc", "tab", "backspace", "ctrl-c", "q", " ", "é"]);
    expect(parseKeys("\x1b[5~\x1b[6~\x1b[Z")).toEqual(["pgup", "pgdn", "shift-tab"]);
  });

  test("clip counts visible characters, keeps colour codes whole and closes them", () => {
    const s = "\x1b[31mred text here\x1b[39m";
    expect(visible(s)).toBe(13);
    expect(visible(clip(s, 6))).toBe(6);
    expect(clip(s, 6)).toBe("\x1b[31mred t…\x1b[0m");
    expect(clip("short", 10)).toBe("short");
    expect(pad("ab", 5)).toBe("ab   ");
  });

  test("wrap breaks at spaces and keeps blank lines", () => {
    expect(wrap("one two three four", 9)).toEqual(["one two", "three", "four"]);
    expect(wrap("a\n\nb", 5)).toEqual(["a", "", "b"]);
    expect(wrap("x".repeat(25), 10).map((l) => l.length)).toEqual([10, 10, 5]);
  });

  test("the screen sends only the rows that changed, nothing for an equal frame, and everything again at a new size", () => {
    const screen = new Screen();
    const first = screen.paint(["one", "two", "three"], 80, 24);
    expect(first).toContain("one");
    expect(first).toContain("three");
    expect(screen.paint(["one", "two", "three"], 80, 24)).toBe("");
    const second = screen.paint(["one", "TWO", "three"], 80, 24);
    expect(second).toContain("\x1b[2;1H");
    expect(second).toContain("TWO");
    expect(second).not.toContain("one");
    expect(second).not.toContain("three");
    // A shorter frame blanks the rows it no longer has.
    expect(screen.paint(["one", "TWO"], 80, 24)).toContain("\x1b[3;1H\x1b[K");
    expect(screen.paint(["one", "TWO"], 100, 24)).toContain("one");
  });
  test("scrolling a block of rows has the terminal scroll it and writes only the rows that are new", () => {
    const screen = new Screen();
    const rows = (from: number) => ["head", ...Array.from({ length: 20 }, (_, i) => `line ${from + i}`), "foot"];
    screen.paint(rows(0), 80, 24);
    const down = screen.paint(rows(1), 80, 24);
    expect(down).toContain("\x1b[2;21r\x1b[1S");
    expect(down.match(/\x1b\[\d+;1H/g)).toHaveLength(1);
    expect(down).toContain("line 20");
    const up = screen.paint(rows(0), 80, 24);
    expect(up).toContain("\x1b[2;21r\x1b[1T");
    expect(up.match(/\x1b\[\d+;1H/g)).toHaveLength(1);
    expect(up).toContain("line 0");
    // A page at a time still moves the block.
    expect(screen.paint(rows(8), 80, 24)).toContain("\x1b[8S");
  });
  test("a frame never has more lines than the screen", () => {
    expect(frame(["a", "b", "c"], 2).match(/\r\n/g)).toHaveLength(1);
  });

  test("a list scrolls so the selection stays on screen", () => {
    expect(windowStart(0, 20, 10, 2)).toBe(0);
    expect(windowStart(19, 20, 10, 2)).toBe(15);
    expect(windowStart(10, 20, 10, 2)).toBe(8);
  });
});

describe("answering a gate", () => {
  test("Enter on a single choice sends the option under the cursor, Space picks another", () => {
    const f = openForm(gate());
    expect(answerOf(f)).toEqual({ selected: ["a"] });
    f.cursor = 1;
    toggle(f);
    toggle(openForm(gate()));
    expect(answerOf(f)).toEqual({ selected: ["b"] });
  });

  test("a multi-choice needs its minimum ticked; a text gate needs enough characters", () => {
    const multi = openForm(gate({ multi: true, min: 2 }));
    toggle(multi);
    expect(answerOf(multi)).toBeNull();
    multi.cursor = 1;
    toggle(multi);
    expect(answerOf(multi)).toEqual({ selected: ["a", "b"] });
    const text = openForm(gate({ input: "text", options: [], min: 3, max: 10 }));
    text.typed = "ab";
    expect(answerOf(text)).toBeNull();
    text.typed = " abc ";
    expect(answerOf(text)).toEqual({ text: "abc" });
    text.typed = "x".repeat(11);
    expect(answerOf(text)).toBeNull();
  });
});

describe("the app", () => {
  const calls: { path: string; body?: unknown }[] = [];
  const fake = (routes: Record<string, unknown>) => {
    const api = new Api("http://x", null);
    api.get = (async (path: string) => routes[path.split("?")[0]!] ?? { ok: true }) as typeof api.get;
    api.post = (async (path: string, body?: unknown) => (calls.push({ path, body }), { ok: true, paneId: "%9" })) as typeof api.post;
    return api;
  };
  const make = (routes: Record<string, unknown>) => new App(fake(routes), () => ({ w: 80, h: 20 }), () => {});
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };

  test("the screen is exactly the terminal's size, with the header, the panes the phone lists, and the hints", async () => {
    calls.length = 0;
    const app = make({ "/api/panes": [pane({ name: "em-pi", status: "attention" }), pane({ paneId: "%2", agent: null, command: "zsh" })], "/api/gates": { gates: [] }, "/api/routines": { runs: [] } });
    await app.poll();
    const lines = renderApp(app);
    expect(lines).toHaveLength(20);
    expect(lines.every((l) => visible(l) <= 80)).toBe(true);
    expect(lines[0]).toContain("1 Panes (1)");
    expect(lines.join("\n")).toContain("em-pi");
    expect(lines.join("\n")).not.toContain("zsh");
    expect(lines[19]).toContain("q quit");
  });

  test("Tab and the digits switch screens and the inbox lists open gates only", async () => {
    const app = make({ "/api/panes": [], "/api/gates": { gates: [gate(), gate({ id: "g2", status: "answered" })] }, "/api/routines": { runs: [] }, "/api/sessions": { sessions: [] } });
    await app.poll();
    await press(app, "2");
    expect(app.tab).toBe("inbox");
    expect(app.gates).toHaveLength(1);
    await press(app, "tab");
    expect(app.tab).toBe("sessions");
    await press(app, "shift-tab", "1");
    expect(app.tab).toBe("panes");
  });

  test("answering a gate posts the answer and leaves the form", async () => {
    calls.length = 0;
    const app = make({ "/api/panes": [], "/api/gates": { gates: [gate()] }, "/api/routines": { runs: [] } });
    await app.poll();
    await press(app, "2", "enter", "down", "enter");
    expect(calls).toEqual([{ path: "/api/gates/g1/answer", body: { selected: ["b"] } }]);
    expect(app.mode.k).toBe("list");
  });

  test("typing into a pane sends the line, and a stray key is not sent", async () => {
    calls.length = 0;
    const app = make({ "/api/panes": [pane()], "/api/gates": { gates: [] }, "/api/routines": { runs: [] }, "/api/panes/%251/screen": { lines: "hello\nworld" } });
    await app.poll();
    await press(app, "enter");
    expect(app.mode).toMatchObject({ k: "pane", lines: ["hello", "world"] });
    await press(app, "z", "i", "h", "i", "enter");
    expect(calls).toEqual([{ path: "/api/panes/%251/send", body: { text: "hi" } }]);
    await press(app, "y", "x", "e", "c", "t", "shift-tab");
    expect(calls.slice(1).map((c) => (c.body as { key: string }).key)).toEqual(["y", "Escape", "Enter", "C-c", "Tab", "BTab"]);
    await press(app, "q");
    expect(app.mode.k).toBe("list");
  });

  test("handing a session over asks first, and only y does it; an agent with no other agent is refused", async () => {
    calls.length = 0;
    const rows = [{ id: "s1", agent: "omp", project: "p", cwd: "/p", title: "T", updated: Date.now(), size: 1 }, { id: "s2", agent: "claude", project: "p", cwd: "/p", title: "C", updated: 1, size: 1 }];
    const app = make({ "/api/panes": [], "/api/gates": { gates: [] }, "/api/routines": { runs: [] }, "/api/sessions": { sessions: rows } });
    await app.poll();
    await press(app, "3", "h", "n");
    expect(calls).toEqual([]);
    await press(app, "h", "y");
    expect(calls).toEqual([{ path: "/api/sessions/s1/handover", body: { to: "agy" } }]);
    expect(app.tab).toBe("panes");
    await press(app, "3", "down", "h");
    expect(app.toast?.bad).toBe(true);
  });

  test("R asks before resuming a session, warns if that agent already runs in the folder, and switches to Panes on y", async () => {
    calls.length = 0;
    const rows = [
      { id: "s1", agent: "omp", project: "p", cwd: "/work/p", title: "Alpha", updated: Date.now(), size: 1 },
      { id: "s2", agent: "claude", project: "q", cwd: "/work/q", title: "Beta", updated: 1, size: 1 },
    ];
    const running = pane({ paneId: "%4", agent: "claude", cwd: "/work/q" });
    const app = make({ "/api/panes": [running], "/api/gates": { gates: [] }, "/api/routines": { runs: [] }, "/api/sessions": { sessions: rows } });
    await app.poll();
    await press(app, "3", "R", "n");
    expect(calls).toEqual([]);
    await press(app, "R", "y");
    expect(calls).toEqual([{ path: "/api/sessions/s1/resume", body: {} }]);
    expect(app.tab).toBe("panes");
    await press(app, "3", "down", "R");
    expect(app.mode).toMatchObject({ k: "confirm" });
    expect((app.mode as { text: string }).text).toContain("already runs in %4");
    await press(app, "n");
  });

  test("autopilot is switched on for four hours and off again", async () => {
    calls.length = 0;
    const app = make({ "/api/panes": [], "/api/gates": { gates: [] }, "/api/routines": { runs: [] } });
    await press(app, "A");
    expect(calls).toEqual([{ path: "/api/autopilot", body: { minutes: 240 } }]);
    app.autopilotUntil = Date.now() + 1000;
    await press(app, "A");
    expect(calls[1]).toEqual({ path: "/api/autopilot", body: { minutes: 0 } });
  });

  test("the autopilot line names the day when the stop is not today", () => {
    const app = make({});
    app.autopilotUntil = Date.now() + 30 * 3_600_000;
    const line = renderApp(app).find((l) => l.includes("Autopilot on until")) ?? "";
    expect(line).toMatch(/Autopilot on until (tomorrow|Mon|Tue|Wed|Thu|Fri|Sat|Sun) /);
    app.autopilotUntil = Date.now() + 1000;
    const soon = renderApp(app).find((l) => l.includes("Autopilot on until")) ?? "";
    expect(soon).not.toMatch(/until (tomorrow|Mon|Tue|Wed|Thu|Fri|Sat|Sun) /);
  });

  test("the inbox badge counts failed and stuck routines, and Enter retries or stops after confirmation", async () => {
    calls.length = 0;
    const failed: RoutineRun = { routine: "nightly", key: "k1", status: "failed", manual: false, started: "2026-12-08T00:00:00Z", finished: "2026-12-08T00:01:00Z", error: "boom", steps: [] };
    const running: RoutineRun = { routine: "sync", key: "k2", status: "running", manual: false, started: "2026-12-08T00:02:00Z", finished: null, error: null, steps: [], live: true, current: { step: "work", since: "2026-12-08T00:02:00Z" } };
    const app = make({ "/api/panes": [], "/api/gates": { gates: [gate()] }, "/api/routines": { runs: [running, failed] } });
    await app.poll();
    expect(renderApp(app)[0]).toContain("2 Inbox (2)");
    await press(app, "2", "down");
    let lines = renderApp(app);
    expect(lines).toHaveLength(20);
    expect(lines.every((l) => visible(l) <= 80)).toBe(true);
    expect(lines.slice(-2).join(" ")).toContain("Enter retry");
    await press(app, "enter", "n");
    expect(calls).toEqual([]);
    await press(app, "enter", "y");
    expect(calls).toEqual([{ path: "/api/routines/nightly/retry", body: undefined }]);
    await press(app, "down");
    expect(renderApp(app).slice(-2).join(" ")).toContain("Enter stop");
    await press(app, "enter", "y");
    expect(calls[1]).toEqual({ path: "/api/routines/sync/stop", body: undefined });
  });

  test("p pins or unpins a pane, and a toggles shell panes on and off", async () => {
    calls.length = 0;
    const p1 = pane({ paneId: "%1", name: "em-pi", pinnedAt: null });
    const shell = pane({ paneId: "%2", agent: null, command: "zsh", cwd: "/work/srv" });
    const app = make({ "/api/panes": [p1, shell], "/api/gates": { gates: [] }, "/api/routines": { runs: [] } });
    await app.poll();
    expect(renderApp(app).join("\n")).not.toContain("srv");
    expect(renderApp(app).slice(-2).join(" ")).toContain("a all");
    await press(app, "a");
    expect(renderApp(app).join("\n")).toContain("srv");
    expect(renderApp(app).slice(-2).join(" ")).toContain("a agents");
    await press(app, "a", "p");
    expect(calls[0]).toEqual({ path: "/api/panes/%251/pin", body: { pinned: true } });
    p1.pinnedAt = 123;
    expect(renderApp(app).join("\n")).toContain("★");
    await press(app, "p");
    expect(calls[1]).toEqual({ path: "/api/panes/%251/pin", body: { pinned: false } });
  });

  test("/ filters panes and sessions, Enter keeps the filter to act on a hit, and Esc clears it", async () => {
    const p1 = pane({ paneId: "%1", name: "alpha", cwd: "/work/a" });
    const p2 = pane({ paneId: "%2", name: "beta", cwd: "/work/b" });
    const rows = [{ id: "s1", agent: "omp", project: "a", cwd: "/work/a", title: "Alpha task", updated: Date.now(), size: 1 }, { id: "s2", agent: "agy", project: "b", cwd: "/work/b", title: "Beta task", updated: 1, size: 1 }];
    const app = make({ "/api/panes": [p1, p2], "/api/gates": { gates: [] }, "/api/routines": { runs: [] }, "/api/sessions": { sessions: rows }, "/api/panes/%252/screen": { lines: "beta screen" }, "/api/sessions/s2": { entries: [], cursor: null } });
    await app.poll();
    await press(app, "/", "b", "e", "t", "a", "enter");
    let text = renderApp(app).join("\n");
    expect(text).toContain("beta");
    expect(text).not.toContain("alpha");
    expect(text).toContain("Filter: beta");
    await press(app, "enter");
    expect(app.mode).toMatchObject({ k: "pane", id: "%2" });
    await press(app, "q", "esc");
    expect(renderApp(app).join("\n")).toContain("alpha");

    await press(app, "3", "/", "b", "e", "x", "backspace", "t", "enter");
    text = renderApp(app).join("\n");
    expect(text).toContain("Beta task");
    expect(text).not.toContain("Alpha task");
    await press(app, "enter");
    expect(app.mode).toMatchObject({ k: "read", id: "s2" });
    await press(app, "q", "esc");
    expect(renderApp(app).join("\n")).toContain("Alpha task");
  });

  test("w toggles notify-when-done on an agent pane", async () => {
    calls.length = 0;
    const p1 = pane({ paneId: "%1", name: "em-pi", watching: false });
    const app = make({ "/api/panes": [p1], "/api/gates": { gates: [] }, "/api/routines": { runs: [] } });
    await app.poll();
    await press(app, "w");
    expect(calls).toEqual([{ path: "/api/panes/%251/watch", body: { on: true } }]);
    p1.watching = true;
    expect(renderApp(app).join("\n")).toContain("watching");
    await press(app, "w");
    expect(calls[1]).toEqual({ path: "/api/panes/%251/watch", body: { on: false } });
  });

  test("↑↓, PgUp/PgDn and g/G scroll an open pane's captured screen while G returns to live tail", async () => {
    const screen = Array.from({ length: 40 }, (_, i) => `row ${i + 1}`).join("\n");
    const app = make({ "/api/panes": [pane({ paneId: "%1", name: "em-pi" })], "/api/gates": { gates: [] }, "/api/routines": { runs: [] }, "/api/panes/%251/screen": { lines: screen } });
    await app.poll();
    await press(app, "enter");
    let text = renderApp(app).join("\n");
    expect(text).toContain("row 40");
    expect(text).not.toContain("row 1\n");
    await press(app, "up");
    text = renderApp(app).join("\n");
    expect(text).toContain("scrolled");
    expect(text).not.toContain("row 40");
    await press(app, "g");
    text = renderApp(app).join("\n");
    expect(text).toContain("row 1");
    await press(app, "G");
    text = renderApp(app).join("\n");
    expect(text).toContain("row 40");
    expect(text).not.toContain("scrolled");
  });

  test("open sessions show open badge and p jumps straight to the live pane from Sessions or transcript", async () => {
    const p1 = pane({ paneId: "%1", name: "em-pi", cwd: "/work/em-pi" });
    const rows = [
      { id: "s1", agent: "omp", project: "em-pi", cwd: "/work/em-pi", title: "Live work", updated: Date.now(), size: 1 },
      { id: "s2", agent: "omp", project: "em-pi", cwd: "/work/em-pi", title: "Old work", updated: 1, size: 1 },
    ];
    const app = make({
      "/api/panes": [p1],
      "/api/gates": { gates: [] },
      "/api/routines": { runs: [] },
      "/api/sessions": { sessions: rows },
      "/api/sessions/open": { sessions: [{ id: "s1", paneId: "%1", label: "0:1.1" }] },
      "/api/sessions/s1": { entries: [{ id: "1", kind: "user", text: "hi" }], cursor: null },
      "/api/panes/%251/screen": { lines: "live pane output" },
    });
    await app.poll();
    await press(app, "3");
    let text = renderApp(app).join("\n");
    expect(text).toContain("open 0:1.1");
    expect(text).toContain("p pane");
    await press(app, "enter");
    expect(app.mode).toMatchObject({ k: "read", id: "s1" });
    text = renderApp(app).join("\n");
    expect(text).toContain("p open pane");
    await press(app, "p");
    expect(app.mode).toMatchObject({ k: "pane", id: "%1", title: "em-pi" });
    expect(renderApp(app).join("\n")).toContain("live pane output");
    await press(app, "q");
    await press(app, "3", "p");
    expect(app.mode).toMatchObject({ k: "pane", id: "%1" });
    await press(app, "q");
    await press(app, "3", "down", "p");
    expect(app.toast?.bad).toBe(true);
    expect(app.mode).toMatchObject({ k: "list" });
  });
});

describe("the stats screen", () => {
  const agents = [{ source: "omp", available: true, requests: 1200, cost: 12.5, tokens: 3_400_000, asOf: 1 }, { source: "agy", available: true, requests: 30, cost: null, tokens: 90_000, asOf: 1 }, { source: "claude", available: false, requests: 0, cost: null, tokens: 0, asOf: null }];
  const gets: string[] = [];
  const mk = () => {
    const api = new Api("http://x", null);
    api.get = (async (path: string) => (gets.push(path), path.startsWith("/api/stats/summary") ? { ok: true, agents } : path === "/api/gates" ? { gates: [] } : path === "/api/routines" ? { runs: [] } : { ok: true })) as typeof api.get;
    return new App(api, () => ({ w: 80, h: 20 }), () => {});
  };

  test("key 4 opens it, lists each agent with the phone's figures, and [ ] change the range", async () => {
    const app = mk();
    app.key("4");
    await Bun.sleep(20);
    expect(app.tab).toBe("stats");
    const text = renderApp(app).join("\n");
    expect(text).toContain("12.50");
    expect(text).toContain("3.4M");
    expect(text).toContain("n/a");
    expect(text).toContain("leaves out agents with no cost figure");
    expect(gets).toContain("/api/stats/summary?range=7d");
    app.key("]");
    await Bun.sleep(20);
    expect(app.range).toBe("30d");
    expect(gets).toContain("/api/stats/summary?range=30d");
    app.key("[");
    app.key("[");
    await Bun.sleep(20);
    expect(app.range).toBe("today");
  });
});
