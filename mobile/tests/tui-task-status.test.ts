import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { startStatusPick, statusKey, statusLines } from "../tui/task-status.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const task = (id: string, status: string, project?: string) => ({ task_id: id, feature_slug: "f", description: `desc ${id}`, status, phase: null, project });
const detail = (status: string) => ({ task_id: "T1", feature_slug: "f", phase: "build", file_path: null, status, notes: null, time_spent_mins: null, human_time_mins: null, total_tokens: null, tokens_estimated: false, implementer: null, lane: null, updated_at: null });

describe("the status picker's keys", () => {
  test("it starts on the task's own status, and a digit names a status without moving", () => {
    const s = startStatusPick("em-pi", "T1", "done");
    expect(s.sel).toBe(2);
    expect(statusKey(s, "4")).toBe("blocked");
    expect(s.sel).toBe(2);
    expect(statusKey(s, "6")).toBeNull();
  });

  test("↑↓ move within the five and stop at the ends; Enter sets the chosen one; Esc backs out", () => {
    const s = startStatusPick("em-pi", "T1", "todo");
    expect(statusKey(s, "up")).toBeNull();
    expect(s.sel).toBe(0);
    statusKey(s, "down");
    expect(statusKey(s, "enter")).toBe("in-progress");
    for (let i = 0; i < 9; i++) statusKey(s, "down");
    expect(statusKey(s, "enter")).toBe("failed");
    expect(statusKey(s, "esc")).toBe("back");
  });

  test("an unknown status (a task read before it loaded) starts on the first row, and the current one is marked", () => {
    const s = startStatusPick("em-pi", "T1", "");
    expect(s.sel).toBe(0);
    expect(statusLines(startStatusPick("em-pi", "T1", "blocked")).map(plain).filter((l) => l.includes("(now)"))).toEqual(["› 4 blocked  (now)"]);
  });
});

describe("setting a task's status in the text client", () => {
  const make = (status = "todo") => {
    const posts: [string, unknown][] = [];
    let now = status;
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      if (path.startsWith("/api/em/tasks/detail")) return { ok: true, task: detail(now) };
      if (path.startsWith("/api/em/tasks")) return { project: "em-pi", projects: ["em-pi", "other"], tasks: [task("T1", now), task("T2", now, "other")], failed: [] };
      return ({ "/api/panes": [], "/api/gates": { gates: [] }, "/api/routines": { runs: [] } } as Record<string, unknown>)[path] ?? { ok: true };
    }) as typeof api.get;
    api.post = (async (path: string, data?: unknown) => {
      posts.push([path, data]);
      now = (data as { status: string }).status;
      return { ok: true };
    }) as typeof api.post;
    return { app: new App(api, () => ({ w: 90, h: 24 }), () => {}), posts };
  };
  const screen = (app: App) => renderApp(app).map(plain).join("\n");
  const open = async (app: App) => {
    await app.poll();
    app.key("6");
    await Bun.sleep(20);
  };

  test("s on a row lists the statuses; a digit posts that status for the row's project and reloads the board", async () => {
    const { app, posts } = make();
    await open(app);
    app.key("s");
    await Bun.sleep(20);
    expect(screen(app)).toContain("2 in-progress");
    app.key("2");
    await Bun.sleep(20);
    expect(posts).toEqual([["/api/em/tasks/status", { project: "em-pi", id: "T1", status: "in-progress" }]]);
    expect(app.toast?.text).toBe("T1 is now in-progress.");
    expect(app.mode.k).toBe("list");
    expect(app.taskList?.tasks[0]?.status).toBe("in-progress");
  });

  test("with every project listed, the status goes to the task's own project, not the list's", async () => {
    const { app, posts } = make();
    await open(app);
    app.key("p");
    await Bun.sleep(20);
    app.key("p");
    await Bun.sleep(20);
    app.key("down");
    app.key("s");
    await Bun.sleep(20);
    app.key("3");
    await Bun.sleep(20);
    expect(posts).toEqual([["/api/em/tasks/status", { project: "other", id: "T2", status: "done" }]]);
  });

  test("choosing the status it already has sends nothing, and Esc leaves it as it was", async () => {
    const { app, posts } = make("blocked");
    await open(app);
    app.key("s");
    await Bun.sleep(20);
    app.key("4");
    await Bun.sleep(20);
    expect(posts).toEqual([]);
    expect(app.toast?.text).toBe("T1 is already blocked.");
    app.key("s");
    await Bun.sleep(20);
    app.key("esc");
    await Bun.sleep(20);
    expect(posts).toEqual([]);
    expect(app.mode.k).toBe("list");
  });

  test("s in an open task sets its status, comes back to the task and shows the new status in its header", async () => {
    const { app, posts } = make();
    await open(app);
    app.key("v");
    await Bun.sleep(20);
    app.key("s");
    await Bun.sleep(20);
    expect(app.mode.k).toBe("taskStatus");
    app.key("down");
    app.key("down");
    app.key("enter");
    await Bun.sleep(20);
    expect(posts).toEqual([["/api/em/tasks/status", { project: "em-pi", id: "T1", status: "done" }]]);
    expect(app.mode.k).toBe("task");
    expect(screen(app)).toContain("T1 done");
  });
});
