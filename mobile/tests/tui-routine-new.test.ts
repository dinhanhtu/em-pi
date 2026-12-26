import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import type { RoutineFileState } from "../tui/routine-file.ts";
import { createRoutineFile, draftNewRoutine, parseNewRoutine } from "../tui/routine-new.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const typed = "# note\nname: Daily Scan!\nproject: /home/x/app \n\nscan the repo\nthen mail me\n";

const make = (draft: object) => {
  const sent: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.post = (async (path: string, body: unknown) => {
    sent.push({ path, body });
    return path === "/api/routines/new" ? { ok: true, file: "/home/x/app/.em/routines/daily-scan.yml" } : { id: "d1" };
  }) as typeof api.post;
  api.get = (async (path: string) => (path === "/api/routines/draft/d1" ? draft : path === "/api/gates" ? { gates: [] } : path === "/api/panes" ? [] : { ok: true, runs: [], known: [] })) as typeof api.get;
  return { api, sent };
};

describe("a new routine written from words in the text client", () => {
  test("the name is slugged as the phone does, the project and the words are told apart, and # lines are dropped", () => {
    expect(parseNewRoutine(typed)).toEqual({ name: "daily-scan", project: "/home/x/app", words: "scan the repo\nthen mail me" });
    expect(parseNewRoutine("name:\nproject:\n")).toEqual({ name: "", project: null, words: "" });
  });

  test("a draft asks for the slug, the project and the words, and comes back as a file nothing has created yet", async () => {
    const { api, sent } = make({ state: "done", yaml: "name: daily-scan\nsteps: []\n", summary: "1 step" });
    const r = await draftNewRoutine(api, async () => typed, () => {}, 1);
    expect(sent).toEqual([{ path: "/api/routines/draft", body: { instruction: "scan the repo\nthen mail me", name: "daily-scan", project: "/home/x/app" } }]);
    expect(r).toMatchObject({ text: "Written: 1 step. Read it, then w creates daily-scan.", bad: false });
    expect("state" in r && r.state).toEqual({ routine: "daily-scan", file: "", yaml: "name: daily-scan\nsteps: []\n", saved: "", from: 0, create: { project: "/home/x/app" } });
  });

  test("no name, no words or a refused draft ask nothing more and open nothing", async () => {
    const { api, sent } = make({ state: "failed", error: "Another routine is being written." });
    expect(await draftNewRoutine(api, async () => "name:\n\n", () => {}, 1)).toEqual({ text: "Nothing written, nothing asked.", bad: false });
    expect(await draftNewRoutine(api, async () => "scan\n", () => {}, 1)).toMatchObject({ bad: true, text: expect.stringContaining("needs a name") });
    expect(await draftNewRoutine(api, async () => "name: a\n", () => {}, 1)).toMatchObject({ bad: true, text: expect.stringContaining("Say what") });
    expect(sent).toEqual([]);
    expect(await draftNewRoutine(api, async () => "name: a\nscan", () => {}, 1)).toEqual({ text: "Another routine is being written.", bad: true });
  });

  test("a draft em does not accept yet still opens, flagged, so e can fix it", async () => {
    const { api } = make({ state: "done", yaml: "x: 1\n", problem: "no steps." });
    const r = await draftNewRoutine(api, async () => "name: a\nscan", () => {}, 1);
    expect(r).toMatchObject({ bad: true, text: "Written, but em does not accept it yet: no steps. e fixes it." });
    expect("state" in r).toBe(true);
  });

  test("w creates it with exactly the text on screen, and the file then belongs to the routine", async () => {
    const { api, sent } = make({});
    const s: RoutineFileState = { routine: "daily-scan", file: "", yaml: "name: daily-scan\n", saved: "", from: 0, create: { project: "/home/x/app" } };
    await createRoutineFile(api, s);
    expect(sent).toEqual([{ path: "/api/routines/new", body: { name: "daily-scan", yaml: "name: daily-scan\n", project: "/home/x/app" } }]);
    expect(s).toEqual({ routine: "daily-scan", file: "/home/x/app/.em/routines/daily-scan.yml", yaml: "name: daily-scan\n", saved: "name: daily-scan\n", from: 0 });
  });

  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };

  test("n on Inbox needs an editor; q will not drop a draft, a refused w keeps it, and w creates it", async () => {
    const { api, sent } = make({});
    const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
    await press(app, "2", "n");
    expect(app.toast).toEqual({ text: "There is no editor here.", bad: true });
    app.mode = { k: "routineFile", routine: "a", file: "", yaml: "name: a\nsteps: []\n", saved: "", from: 0, create: {} };
    expect(renderApp(app).map(plain).join("\n")).toContain("new, not created yet");
    await press(app, "q");
    expect(app.mode.k).toBe("routineFile");
    const post = api.post;
    api.post = (async () => {
      throw new Error("A routine called a already exists.");
    }) as typeof api.post;
    await press(app, "w");
    expect(app.toast?.text).toBe("A routine called a already exists.");
    expect(renderApp(app).map(plain).join("\n")).toContain("new, not created yet");
    api.post = post;
    await press(app, "w");
    expect(sent.at(-1)).toEqual({ path: "/api/routines/new", body: { name: "a", yaml: "name: a\nsteps: []\n" } });
    await press(app, "q");
    expect((app.mode as { k: string }).k).toBe("list"); // the routines list has not caught up with the new file yet, so there is no flow to go back to
  });
});
