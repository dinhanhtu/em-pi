import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { monitorHead, monitorLines, projectLines } from "../tui/monitor.ts";
import { renderApp } from "../tui/render.ts";
import type { MonitorData } from "../web/src/monitorLogic.ts";
import type { Pane } from "../web/src/types.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (paneId: string, status: "attention" | "working" | "idle") => ({ paneId, name: paneId, folder: "em-pi", agent: "omp", status, forMs: 0, model: null, contextPercent: null, branch: null, changed: 0, ahead: 0, lastPrompt: null });
const data = (): MonitorData => ({
  at: 1,
  panes: [pane("%1", "attention"), pane("%2", "working"), pane("%3", "idle")],
  projects: [{ project: "em-pi", panes: 3, waiting: 1, working: 1, idle: 1, tasks: { todo: 2, inProgress: 1, blocked: 0, failed: 0, done: 5 } }],
  issues: [
    { kind: "waiting", level: "high", text: "em-pi waits for you", paneId: "%1" },
    { kind: "quota", level: "med", text: "Claude quota is low" },
    { kind: "task", level: "med", text: "A task is blocked", paneId: "%9" },
  ],
  openTasks: 3,
  failedBoards: [],
});

describe("the Monitor tab's lines", () => {
  test("the headline counts what the phone's does", () => {
    expect(monitorHead(data())).toBe("3 panes · 1 working · 1 waiting · 3 to settle · 3 open tasks");
  });

  test("an issue with no pane says so, and an empty list says nothing needs you", () => {
    const out = monitorLines(data(), 0, 20, 80).map(plain);
    expect(out.some((l) => l.includes("Claude quota is low") && l.includes("(no pane)"))).toBe(true);
    expect(out.some((l) => l.includes("em-pi waits for you") && !l.includes("(no pane)"))).toBe(true);
    expect(monitorLines({ ...data(), issues: [] }, 0, 20, 80).map(plain).join("\n")).toContain("Nothing needs you.");
  });

  test("a long list keeps the selected issue on screen", () => {
    const d = data();
    d.issues = Array.from({ length: 30 }, (_, i) => ({ kind: "long" as const, level: "med" as const, text: `issue number ${i}`, paneId: "%1" }));
    expect(monitorLines(d, 25, 10, 80).map(plain).join("\n")).toContain("issue number 25");
  });

  test("each project gets a line with its panes and open work", () => {
    expect(projectLines(data()).map(plain).join("\n")).toMatch(/em-pi\s+1 working, 1 waiting, 1 idle · 1 in progress, 2 to do/);
    expect(projectLines({ ...data(), projects: [] })).toEqual([]);
  });

  test("a project lists the strips of its busy agents by pane id, and an agent with nothing to show adds no rows", () => {
    const busy = { paneId: "%2", cwd: "/home/x/em-pi", agent: "omp", status: "working", name: "api", pinnedAt: null, lastChange: 0, busy: true, tool: { name: "bash", text: "run the tests" }, activity: [], subs: [], jobs: [] } as unknown as Pane;
    const quiet = { ...busy, paneId: "%3", name: "idle one", busy: false, tool: null, status: "idle" } as unknown as Pane;
    const other = { ...busy, paneId: "%9", name: "elsewhere" } as unknown as Pane;
    const out = projectLines(data(), [busy, quiet, other], 80).map(plain).join("\n");
    expect(out).toContain("@api");
    expect(out).toContain("bash run the tests");
    expect(out).not.toContain("idle one");
    expect(out).not.toContain("elsewhere");
    expect(projectLines(data(), [quiet], 80)).toEqual(projectLines(data()));
  });
});

describe("the Monitor tab in the text client", () => {
  const make = () => {
    const api = new Api("http://x", "t");
    const live = [{ paneId: "%1", cwd: "/home/x/em-pi", agent: "omp", status: "attention", name: null, pinnedAt: null }];
    api.get = (async (path: string) => {
      if (path === "/api/monitor") return data();
      if (path.startsWith("/api/panes/") && path.includes("/screen")) return { lines: "hello" };
      return ({ "/api/panes": live, "/api/gates": { gates: [] }, "/api/routines": { runs: [] } } as Record<string, unknown>)[path] ?? { ok: true };
    }) as typeof api.get;
    return new App(api, () => ({ w: 90, h: 24 }), () => {});
  };

  test("key 5 opens it and Enter on an issue opens that pane; an issue whose pane has closed says so", async () => {
    const app = make();
    await app.poll();
    app.key("5");
    await Bun.sleep(20);
    expect(app.tab).toBe("monitor");
    expect(renderApp(app).map(plain).join("\n")).toContain("em-pi waits for you");
    app.key("enter");
    await Bun.sleep(20);
    expect(app.mode.k).toBe("pane");
    app.mode = { k: "list" };
    app.sel.monitor = 2;
    app.key("enter");
    await Bun.sleep(20);
    expect(app.mode.k).toBe("list");
    expect(app.toast?.text).toBe("That pane has closed.");
  });
});
