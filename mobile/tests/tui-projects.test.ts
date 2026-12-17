import { describe, expect, test } from "bun:test";
import type { Project } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { openIn, projectsKey, shownProjects, startProjects } from "../tui/projects.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const proj = (name: string, open = 0): Project => ({ name, git: true, open }) as Project;

describe("Open a project", () => {
  test("typing filters by every word, Tab cycles what starts, Esc clears then leaves", () => {
    const s = startProjects([proj("em-pi"), proj("em-web"), proj("notes")]);
    for (const k of ["e", "m", " ", "w"]) projectsKey(s, k);
    expect(shownProjects(s).map((p) => p.name)).toEqual(["em-web"]);
    projectsKey(s, "tab");
    projectsKey(s, "shift-tab");
    projectsKey(s, "shift-tab");
    expect(s.start).toBe(3);
    expect(projectsKey(s, "esc")).toBeNull();
    expect(s.query).toBe("");
    expect(projectsKey(s, "esc")).toBe("back");
    s.query = "zzz";
    expect(projectsKey(s, "enter")).toBeNull();
  });

  test("a reply that never arrived is checked against the live open count, so a retry cannot open a second window", async () => {
    const blip = Object.assign(new Error("502"), { blip: true });
    const api = { post: async () => Promise.reject(blip), get: async () => ({ projects: [proj("em-pi", 2)] }) } as unknown as Api;
    expect(await openIn(api, proj("em-pi", 1), 0, async () => {})).toEqual({ note: "It opened on the workstation — it is in Panes now.", bad: false });
    const down = { post: async () => Promise.reject(new Error("No such project.")), get: async () => ({ projects: [] }) } as unknown as Api;
    expect(await openIn(down, proj("x"), 0, async () => {})).toEqual({ note: "No such project.", bad: true });
  });

  test("o lists the folders, Enter opens one with the chosen agent and shows the new rex pane", async () => {
    const calls: { path: string; body?: unknown }[] = [];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => (path.startsWith("/api/projects") ? { projects: [proj("em-pi"), proj("notes")] } : path.includes("/screen") ? { lines: "hello" } : path === "/api/panes" ? [] : { gates: [], runs: [] })) as typeof api.get;
    api.post = (async (path: string, body?: unknown) => (calls.push({ path, body }), { paneId: "rx:7" })) as typeof api.post;
    const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
    const press = async (...keys: string[]) => {
      for (const k of keys) (app.key(k), await Bun.sleep(5));
    };
    await press("o");
    expect(renderApp(app).map(plain).join("\n")).toContain("Open a project");
    await press("n", "tab", "tab", "enter");
    expect(calls).toEqual([{ path: "/api/projects/open", body: { name: "notes", agent: "claude" } }]);
    expect(app.mode).toMatchObject({ k: "pane", id: "rx:7", title: "notes" });
    expect(renderApp(app).map(plain).join("\n")).toContain("hello");
  });
});
