import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { nextProject, stepStatus, taskLines, taskTarget, type TaskList } from "../tui/tasks.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const task = (id: string, description: string, project?: string) => ({ task_id: id, feature_slug: "f", description, status: "todo", phase: null, project });
const list = (over: Partial<TaskList> = {}): TaskList => ({ project: "em-pi", projects: ["em-pi", "other"], tasks: [task("T1", "First\n  thing"), task("T2", "Second")], failed: [], ...over });
const pane = (paneId: string, cwd: string, status: string) => ({ paneId, cwd, agent: "omp", status, name: null, pinnedAt: null }) as unknown as Pane;

describe("the Tasks tab's pure parts", () => {
  test("the status chips step both ways and wrap", () => {
    expect(stepStatus("todo", -1)).toBe("all");
    expect(stepStatus("all", 1)).toBe("todo");
    expect(stepStatus("todo", 1)).toBe("in-progress");
  });

  test("the project cycle starts at all, and a project that has gone starts over from the first", () => {
    expect(nextProject(list(), "em-pi")).toBe("other");
    expect(nextProject(list(), "other")).toBe("all");
    expect(nextProject(list(), "all")).toBe("em-pi");
    expect(nextProject(list(), "gone")).toBe("em-pi");
  });

  test("rows show the description on one line, a project tag only when every project is listed, and keep the selection in view", () => {
    const out = taskLines(list(), 0, 5, 80).map(plain);
    expect(out[0]).toContain("T1  First thing");
    expect(out[0]).not.toContain("em-pi");
    const all = list({ project: "all", tasks: [task("T3", "Third", "other")] });
    expect(taskLines(all, 0, 5, 80).map(plain)[0]).toContain("other T3");
    const long = list({ tasks: Array.from({ length: 30 }, (_, i) => task(`T${i}`, `task number ${i}`)) });
    expect(taskLines(long, 25, 6, 80).map(plain).join("\n")).toContain("task number 25");
    expect(taskLines(list({ tasks: [] }), 0, 5, 80).map(plain).join("")).toContain("No tasks with this status.");
  });

  test("the selected task shows the strip of the agent it would go to; the others stay one row", () => {
    const busy = { ...pane("%1", "/x/em-pi", "working"), busy: true, tool: { name: "bash", text: "run the tests" }, activity: [], subs: [], jobs: [] } as unknown as Pane;
    const out = taskLines(list(), 0, 8, 80, [busy]).map(plain);
    expect(out.findIndex((r) => r.includes("T2"))).toBe(out.findIndex((r) => r.includes("T1")) + 3);
    expect(out[2]).toContain("bash run the tests");
    expect(taskLines(list(), 1, 8, 80, [pane("%9", "/x/other", "idle")]).map(plain)).toHaveLength(2);
  });

  test("a task goes only to an agent open in its own project, idle before working", () => {
    const panes = [pane("%1", "/x/other", "idle"), pane("%2", "/x/em-pi", "working"), pane("%3", "/x/em-pi", "idle")];
    expect(taskTarget(panes, task("T1", "d"), list())?.paneId).toBe("%3");
    expect(taskTarget([panes[0]!], task("T1", "d"), list())).toBeUndefined();
    expect(taskTarget(panes, task("T3", "d", "other"), list({ project: "all" }))?.paneId).toBe("%1");
  });
});

describe("the Tasks tab in the text client", () => {
  const make = () => {
    const calls: { get: string[]; post: [string, unknown][] } = { get: [], post: [] };
    const api = new Api("http://x", "t");
    const live = [pane("%1", "/home/x/em-pi", "idle")];
    api.get = (async (path: string) => {
      if (path.startsWith("/api/em/tasks")) {
        calls.get.push(path);
        return list({ tasks: [task("T1", `listed under ${new URL(path, "http://x").searchParams.get("status")}`)] });
      }
      return ({ "/api/panes": live, "/api/gates": { gates: [] }, "/api/routines": { runs: [] } } as Record<string, unknown>)[path] ?? { ok: true };
    }) as typeof api.get;
    api.post = (async (path: string, data?: unknown) => (calls.post.push([path, data]), { ok: true })) as typeof api.post;
    return { app: new App(api, () => ({ w: 90, h: 24 }), () => {}), calls };
  };

  test("key 6 lists the board; ] moves to the next status and reloads under that name; p picks the next project", async () => {
    const { app, calls } = make();
    await app.poll();
    app.key("6");
    await Bun.sleep(20);
    expect(app.tab).toBe("tasks");
    expect(renderApp(app).map(plain).join("\n")).toContain("listed under todo");
    app.key("]");
    await Bun.sleep(20);
    expect(calls.get.at(-1)).toBe("/api/em/tasks?status=in-progress&project=em-pi");
    expect(renderApp(app).map(plain).join("\n")).toContain("listed under in-progress");
    app.key("p");
    await Bun.sleep(20);
    expect(calls.get.at(-1)).toBe("/api/em/tasks?status=in-progress&project=other");
  });

  test("Enter asks first and sends the task's prompt only on y; n sends nothing", async () => {
    const { app, calls } = make();
    await app.poll();
    app.key("6");
    await Bun.sleep(20);
    app.key("enter");
    await Bun.sleep(20);
    expect(app.mode.k).toBe("confirm");
    expect(renderApp(app).map(plain).join("\n")).toContain("Send T1 to omp in em-pi?");
    app.key("n");
    await Bun.sleep(20);
    expect(calls.post).toEqual([]);
    app.key("enter");
    await Bun.sleep(20);
    app.key("y");
    await Bun.sleep(20);
    expect(calls.post).toEqual([["/api/panes/%251/send", { text: "Work on the em-pi task T1: listed under todo" }]]);
    expect(app.toast?.text).toBe("Sent T1.");
  });
});

describe("a task read in full from the Tasks tab", () => {
  const detail = (notes: string | null) => ({ task_id: "T1", feature_slug: "f", phase: "build", file_path: null, status: "todo", notes, time_spent_mins: 90, human_time_mins: null, total_tokens: null, tokens_estimated: false, implementer: null, lane: null, updated_at: null });
  const make = () => {
    const posts: [string, unknown][] = [];
    let notes: string | null = "first note";
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => {
      if (path.startsWith("/api/em/tasks/detail")) return { ok: true, task: detail(notes) };
      if (path.startsWith("/api/em/tasks")) return list();
      return ({ "/api/panes": [], "/api/gates": { gates: [] }, "/api/routines": { runs: [] } } as Record<string, unknown>)[path] ?? { ok: true };
    }) as typeof api.get;
    api.post = (async (path: string, data?: unknown) => {
      posts.push([path, data]);
      notes = `${notes}\n${(data as { note: string }).note}`;
      return { ok: true };
    }) as typeof api.post;
    return { app: new App(api, () => ({ w: 90, h: 24 }), () => {}), posts };
  };
  const screen = (app: App) => renderApp(app).map(plain).join("\n");

  test("v shows the phase, the time spent and the notes; q goes back to the list", async () => {
    const { app } = make();
    await app.poll();
    app.key("6");
    await Bun.sleep(20);
    app.key("v");
    await Bun.sleep(20);
    expect(screen(app)).toContain("build");
    expect(screen(app)).toContain("1h 30m");
    expect(screen(app)).toContain("first note");
    app.key("q");
    await Bun.sleep(20);
    expect(screen(app)).toContain("First");
  });

  test("n types a note that Enter posts for the task's own project, then shows it; Esc posts nothing", async () => {
    const { app, posts } = make();
    await app.poll();
    app.key("6");
    await Bun.sleep(20);
    app.key("v");
    await Bun.sleep(20);
    for (const k of "n" + "oops") app.key(k);
    app.key("esc");
    await Bun.sleep(20);
    expect(posts).toEqual([]);
    for (const k of "n" + "second note") app.key(k);
    app.key("enter");
    await Bun.sleep(40);
    expect(posts).toEqual([["/api/em/tasks/note", { project: "em-pi", id: "T1", note: "second note" }]]);
    expect(screen(app)).toContain("second note");
  });
});
