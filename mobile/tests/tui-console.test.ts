import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { folderStrips } from "../tui/activity.ts";
import { App } from "../tui/app.ts";
import { consoleLines, startConsole, type ConsoleRun } from "../tui/console.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const run = (over: Partial<ConsoleRun>): ConsoleRun => ({ id: "aaaaaaaa", command: "ls", ended: 5, exit: 0, output: "", ...over });
const projects = [
  { name: "alpha", git: true, open: 0 },
  { name: "beta", git: false, open: 0 },
];

describe("what a run looks like", () => {
  const rows = (runs: ConsoleRun[]) => consoleLines({ ...startConsole(projects, "alpha"), runs }, 60).map(plain);

  test("colour codes are dropped, a rewritten progress line keeps its last version, and the state follows the command", () => {
    const out = rows([run({ command: "build", exit: 2, output: "\x1b[31mred\x1b[0m\n10%\r50%\r100%\n" }), run({ id: "bbbbbbbb", command: "sleep 9", ended: null, exit: null })]);
    expect(out).toContain("$ build exit 2");
    expect(out).toContain("  red");
    expect(out).toContain("  100%");
    expect(out.join("\n")).not.toContain("50%");
    expect(out).toContain("$ sleep 9 running");
  });

  test("a long output shows its end and says how much is above", () => {
    const out = rows([run({ output: Array.from({ length: 60 }, (_, i) => `line ${i}`).join("\n") })]);
    expect(out).toContain("  … 20 earlier lines");
    expect(out).toContain("  line 59");
    expect(out).not.toContain("  line 19");
  });
});

describe("the agents shown above a Console's log", () => {
  const at = (paneId: string, cwd: string, busy: boolean) => ({ paneId, cwd, agent: "omp", status: busy ? "working" : "idle", name: null, pinnedAt: null, lastChange: 0, busy, tool: busy ? { name: "bash", text: "run the tests" } : null, activity: [], subs: [], jobs: [] }) as unknown as Pane;

  test("an agent in the project folder or below it shows its strip; one elsewhere, a folder that only shares the prefix, or an idle one does not", () => {
    const panes = [at("%1", "/h/em-pi", true), at("%2", "/h/em-pi/mobile", true), at("%3", "/h/em-pi-old", true), at("%4", "/h/shop", true), at("%5", "/h/em-pi", false)];
    const out = folderStrips(panes, "/h/em-pi", false, 80).map(plain).join("\n");
    expect(out).toContain("bash run the tests");
    expect(out.match(/@/g)).toHaveLength(2);
    expect(out).not.toContain("em-pi-old");
    expect(folderStrips(panes, "", false, 80)).toEqual([]);
  });
});

describe("the global Console in the text client", () => {
  const make = () => {
    const calls: { get: string[]; post: [string, unknown][] } = { get: [], post: [] };
    const kept: ConsoleRun[] = [];
    const api = new Api("http://x", "t");
    const live = [{ paneId: "%1", cwd: "/home/x/beta", agent: "omp", status: "idle", name: null, pinnedAt: null } as unknown as Pane];
    api.get = (async (path: string) => {
      calls.get.push(path);
      if (path === "/api/projects") return { ok: true, projects };
      if (path.endsWith("/console")) return { ok: true, cwd: "/p", runs: [...kept].reverse() };
      if (path.includes("/screen")) return { ok: true, lines: "pane screen" };
      return ({ "/api/panes": live, "/api/gates": { gates: [] }, "/api/routines": { runs: [] } } as Record<string, unknown>)[path] ?? { ok: true };
    }) as typeof api.get;
    api.post = (async (path: string, data?: unknown) => {
      calls.post.push([path, data]);
      if (path.endsWith("/console")) kept.push(run({ id: `${kept.length}`.padStart(8, "0"), command: (data as { command: string }).command, ended: null, exit: null, output: "/p\n" }));
      if (path.endsWith("/stop")) kept[kept.length - 1]!.ended = 9;
      return { ok: true };
    }) as typeof api.post;
    return { app: new App(api, () => ({ w: 90, h: 24 }), () => {}), calls, kept };
  };
  const screen = (app: App) => renderApp(app).map(plain).join("\n");
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(15));
  };

  test("~ asks for a project first, runs the typed command there with the folder's own path, and shows its output", async () => {
    const { app, calls } = make();
    await app.poll();
    await press(app, "~");
    expect(screen(app)).toContain("Pick the project to run commands in");
    await press(app, "b", "enter");
    expect(calls.get.at(-1)).toBe("/api/projects/beta/console");
    await press(app, "p", "w", "d", "enter");
    expect(calls.post).toEqual([["/api/projects/beta/console", { command: "pwd" }]]);
    expect(screen(app)).toContain("$ pwd running");
    expect(screen(app)).toContain("  /p");
  });

  test("↑ brings back the last command, Esc reads, s stops what runs, and q returns to the list", async () => {
    const { app, calls } = make();
    await app.poll();
    await press(app, "~", "enter");
    await press(app, "s", "l", "enter", "up");
    expect(screen(app)).toContain("› sl");
    await press(app, "esc", "s");
    expect(calls.post.at(-1)![0]).toMatch(/\/api\/projects\/alpha\/console\/0+\/stop$/);
    await press(app, "q");
    expect(app.mode.k).toBe("list");
  });

  test("from an open pane it opens in that pane's project, and q comes back to the pane", async () => {
    const { app, calls } = make();
    await app.poll();
    await press(app, "enter");
    expect(app.mode.k).toBe("pane");
    await press(app, "~");
    expect(app.mode.k).toBe("console");
    expect(calls.get.at(-1)).toBe("/api/projects/beta/console");
    expect(screen(app)).toContain("Console · beta");
    await press(app, "esc", "q");
    expect(app.mode.k).toBe("pane");
  });

  test("the list comes back to the last project used, while a pane's own project wins inside the pane", async () => {
    const { app, calls } = make();
    await app.poll();
    await press(app, "~", "enter", "esc", "q"); // alpha is first in the picker
    await press(app, "~");
    expect(calls.get.at(-1)).toBe("/api/projects/alpha/console");
    await press(app, "esc", "q", "enter", "~");
    expect(calls.get.at(-1)).toBe("/api/projects/beta/console");
  });
  test("Tab finishes the typed line from the host's shell history, keeps it when nothing continues it, and drops an answer that came after another key", async () => {
    const { app, calls } = make();
    const get = app.api.get;
    let reply: string[] = ["git status --short"];
    let hold = false;
    app.api.get = (async (path: string) => {
      if (!path.startsWith("/api/console/history")) return get(path);
      calls.get.push(path);
      if (hold) await Bun.sleep(60);
      return { ok: true, commands: reply };
    }) as typeof app.api.get;
    await app.poll();
    await press(app, "~", "enter", "g", "i", "t", " ", "s", "tab");
    expect(calls.get.at(-1)).toBe("/api/console/history?prefix=git%20s&limit=1");
    expect(screen(app)).toContain("› git status --short");
    reply = [];
    await press(app, "esc", "i", "x", "tab");
    expect(screen(app)).toContain("› x");
    expect(screen(app)).toContain("Nothing in the shell history");
    reply = ["xargs -n1"];
    hold = true;
    app.key("tab");
    await Bun.sleep(10);
    app.key("y");
    await Bun.sleep(100);
    expect(screen(app)).toContain("› xy");
  });
});
