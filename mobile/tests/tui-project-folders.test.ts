import { describe, expect, test } from "bun:test";
import { Api, ApiError } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { type Folders } from "../tui/project-folders.ts";
import { renderApp } from "../tui/render.ts";

describe("The routine project folders in the text client", () => {
  const make = (initial: Folders, refuse: string | null = null) => {
    let folders = initial;
    const calls: string[] = [];
    const api = new Api("http://x", null);
    api.get = (async (path: string) => (path === "/api/routines/projects" ? { ok: true, ...folders } : { ok: true, gates: [], runs: [], sessions: [] })) as typeof api.get;
    api.post = (async (path: string, body?: { folder: string }) => {
      calls.push(`POST ${path} ${JSON.stringify(body)}`);
      if (refuse) throw new ApiError(refuse);
      folders = { ...folders, projects: [...folders.projects, body!.folder], candidates: folders.candidates.filter((c) => c !== body!.folder) };
      return { ok: true };
    }) as typeof api.post;
    api.del = (async (path: string) => {
      calls.push(`DELETE ${path}`);
      const gone = new URL(`http://x${path}`).searchParams.get("folder");
      folders = { ...folders, projects: folders.projects.filter((p) => p !== gone) };
      return { ok: true };
    }) as typeof api.del;
    return { app: new App(api, () => ({ w: 100, h: 20 }), () => {}), calls };
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };
  const type = (app: App, text: string) => press(app, ...text);
  const screen = (app: App) => renderApp(app).join("\n").replace(/\x1b\[[0-9;]*m/g, "");
  const start: Folders = { current: "/home/me/em", projects: ["/home/me/shop"], candidates: ["/home/me/blog"] };

  test("F on the Inbox shows the folder em runs in, the listed ones and the open terminals' folders", async () => {
    const { app } = make(start);
    await press(app, "2", "F");
    const text = screen(app);
    expect(text).toContain("always read");
    expect(text).toContain("/home/me/shop");
    expect(text).toContain("open in a terminal: /home/me/blog");
  });

  test("Enter on an open terminal's folder adds it, and x on a listed one stops reading it", async () => {
    const { app, calls } = make(start);
    await press(app, "2", "F", "enter"); // the cursor starts on the listed folder: nothing is sent
    expect(calls).toEqual([]);
    await press(app, "j", "enter");
    expect(calls).toEqual(['POST /api/routines/projects {"folder":"/home/me/blog"}']);
    expect(screen(app)).not.toContain("open in a terminal");
    await press(app, "k", "x");
    expect(calls[1]).toBe("DELETE /api/routines/projects?folder=%2Fhome%2Fme%2Fshop");
    expect(screen(app)).not.toContain("/home/me/shop");
  });

  test("a typed path that is not a full one is refused on screen and nothing is sent", async () => {
    const { app, calls } = make(start);
    await press(app, "2", "F", "n");
    await type(app, "code/shop");
    await press(app, "enter");
    expect(calls).toEqual([]);
    expect(screen(app)).toContain("full path");
    await press(app, "esc");
    expect(screen(app)).not.toContain("Folder ›");
  });

  test("a folder the server refuses keeps what was typed, worded as the server did", async () => {
    const { app } = make(start, "That folder does not exist.");
    await press(app, "2", "F", "n");
    await type(app, "/nope");
    await press(app, "enter");
    const text = screen(app);
    expect(text).toContain("That folder does not exist.");
    expect(text).toContain("Folder › /nope");
  });

  test("a typed full path is added and the list shows it", async () => {
    const { app, calls } = make({ current: "/home/me/em", projects: [], candidates: [] });
    await press(app, "2", "F");
    expect(screen(app)).toContain("n types a folder");
    await press(app, "n");
    await type(app, "/home/me/new");
    await press(app, "enter");
    expect(calls).toEqual(['POST /api/routines/projects {"folder":"/home/me/new"}']);
    expect(screen(app)).toContain("/home/me/new");
    expect(screen(app)).not.toContain("Folder ›");
  });
});
