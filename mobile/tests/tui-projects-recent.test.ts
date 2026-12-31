import { describe, expect, test } from "bun:test";
import type { Project } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { projectsKey, projectsLines, shownProjects, startProjects } from "../tui/projects.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const proj = (name: string): Project => ({ name, git: true, open: 0 }) as Project;
const all = ["alpha", "beta", "em-pi", "gamma"].map(proj);

describe("Open a project lists the recent ones first", () => {
  test("recent projects lead, newest first, and the filter still narrows them", () => {
    const s = startProjects(all, undefined, ["gamma", "beta", "gone"]);
    expect(shownProjects(s).map((p) => p.name)).toEqual(["gamma", "beta", "alpha", "em-pi"]);
    projectsKey(s, "a");
    expect(shownProjects(s).map((p) => p.name)).toEqual(["gamma", "beta", "alpha"]);
    projectsKey(s, "l");
    expect(shownProjects(s).map((p) => p.name)).toEqual(["alpha"]);
  });

  test("a project opened here comes first the next time, marked recent, for a rex pane too", async () => {
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => (path.startsWith("/api/projects") ? { projects: all } : path.includes("/screen") ? { lines: "hello" } : path === "/api/panes" ? [] : { gates: [], runs: [] })) as typeof api.get;
    api.post = (async () => ({ paneId: "rx:4" })) as typeof api.post;
    const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
    // The key handlers resolve on stubbed fetches alone, so one macrotask flush waits for each key's work.
    const press = async (...keys: string[]) => {
      for (const k of keys) {
        app.key(k);
        const { promise, resolve } = Promise.withResolvers<void>();
        setImmediate(resolve);
        await promise;
      }
    };
    await press("o");
    expect(renderApp(app).map(plain).join("\n")).not.toContain("recent");
    await press("e", "m", "enter");
    expect(app.mode).toMatchObject({ k: "pane", id: "rx:4", title: "em-pi" });
    await press("esc", "o");
    expect(app.mode).toMatchObject({ k: "projects" });
    const rows = renderApp(app).map(plain);
    expect(rows.find((r) => r.includes("recent"))).toContain("em-pi");
    expect(rows.findIndex((r) => r.includes("em-pi"))).toBeLessThan(rows.findIndex((r) => r.includes("alpha")));
  });
});

describe("Open a project can show only the projects with a pane open", () => {
  const some = [{ ...proj("alpha"), open: 0 }, { ...proj("beta"), open: 2 }, { ...proj("em-pi"), open: 1 }] as Project[];

  test("Ctrl-O narrows to the open ones, the filter still applies, and a second press shows all again", () => {
    const s = startProjects(some);
    projectsKey(s, "ctrl-o");
    expect(shownProjects(s).map((p) => p.name)).toEqual(["beta", "em-pi"]);
    projectsKey(s, "e");
    projectsKey(s, "m");
    expect(shownProjects(s).map((p) => p.name)).toEqual(["em-pi"]);
    projectsKey(s, "ctrl-o");
    expect(shownProjects(s).map((p) => p.name)).toEqual(["em-pi"]);
    s.query = "";
    expect(shownProjects(s)).toHaveLength(3);
  });

  test("with no pane open the key does nothing, and the row says what is shown", () => {
    const none = startProjects(all);
    projectsKey(none, "ctrl-o");
    expect(none.openOnly).toBe(false);
    expect(projectsLines(none, 10, 80).map(plain).join("\n")).not.toContain("Open now");
    const s = startProjects(some);
    projectsKey(s, "ctrl-o");
    const rows = projectsLines(s, 10, 80).map(plain);
    expect(rows.some((r) => r.includes("Open now · 2"))).toBe(true);
    expect(rows.some((r) => r.includes("alpha"))).toBe(false);
  });
});
