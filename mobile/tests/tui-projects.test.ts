import { describe, expect, test } from "bun:test";
import type { Project } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { NOTE_MAX, openIn, projectsKey, sendNote, shownProjects, startProjects } from "../tui/projects.ts";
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

  test("N types an issue note without touching the filter; Esc drops it, Enter sends", () => {
    const s = startProjects([proj("em-pi"), proj("notes")]);
    projectsKey(s, "n");
    expect(s.note).toBeNull();
    expect(shownProjects(s).map((p) => p.name)).toEqual(["notes"]);
    projectsKey(s, "N");
    for (const ch of "fix login page") projectsKey(s, ch);
    expect(s.note).toBe("fix login page");
    expect(shownProjects(s).map((p) => p.name)).toEqual(["notes"]);
    projectsKey(s, "backspace");
    expect(s.note).toBe("fix login pag");
    expect(projectsKey(s, "enter")).toBe("send");
    s.note = "   ";
    expect(projectsKey(s, "enter")).toBeNull();
    s.note = "x".repeat(NOTE_MAX);
    projectsKey(s, "y");
    expect(s.note.length).toBe(NOTE_MAX);
    expect(projectsKey(s, "esc")).toBeNull();
    expect(s.note).toBeNull();
    expect(s.query).toBe("n");
  });

  test("a refused note keeps its words for the screen", async () => {
    const api = { post: async () => Promise.reject(new Error("Not a project name.")) } as unknown as Api;
    expect(await sendNote(api, "x", "y")).toEqual({ note: "Not a project name." });
  });

  test("N then Enter posts the note for the chosen project and opens that pane with the draft, as the phone does", async () => {
    const calls: { path: string; body?: unknown }[] = [];
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => (path.startsWith("/api/projects") ? { projects: [proj("em-pi"), proj("notes")] } : path.includes("/screen") ? { lines: "hello" } : path === "/api/panes" ? [] : { gates: [], runs: [] })) as typeof api.get;
    api.post = (async (path: string, body?: unknown) => (calls.push({ path, body }), path === "/api/projects/note" ? { paneId: "rx:9", sent: false, reason: "Started an agent there; your note waits in its input box." } : { paneId: "rx:1" })) as typeof api.post;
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
    await press("o", "down");
    await press("N", "esc");
    expect(app.mode).toMatchObject({ k: "projects" });
    await press("N", "f", "i", "x", " ", "l", "o", "g", "i", "n");
    expect(renderApp(app).map(plain).join("\n")).toContain("Issue note for notes");
    await press("enter");
    expect(calls).toEqual([{ path: "/api/projects/note", body: { name: "notes", text: "fix login" } }]);
    expect(app.mode).toMatchObject({ k: "pane", id: "rx:9", title: "notes", typing: "fix login" });
    expect(renderApp(app).map(plain).join("\n")).toContain("your note waits in its input box");
  });

  test("a note typed into a live agent leaves no draft in the pane", async () => {
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => (path.startsWith("/api/projects") ? { projects: [proj("em-pi")] } : path.includes("/screen") ? { lines: "hello" } : path === "/api/panes" ? [] : { gates: [], runs: [] })) as typeof api.get;
    api.post = (async (path: string) => (path === "/api/projects/note" ? { paneId: "rx:3", sent: true } : { paneId: "rx:1" })) as typeof api.post;
    const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
    const press = async (...keys: string[]) => {
      for (const k of keys) {
        app.key(k);
        const { promise, resolve } = Promise.withResolvers<void>();
        setImmediate(resolve);
        await promise;
      }
    };
    await press("o", "N", "c", "h", "e", "c", "k", " ", "q", "u", "o", "t", "a");
    await press("enter");
    expect(app.mode).toMatchObject({ k: "pane", id: "rx:3", typing: null });
    expect(renderApp(app).map(plain).join("\n")).not.toContain("input box");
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
