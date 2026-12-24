import { describe, expect, test } from "bun:test";
import type { Pane, Snippet } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { dropAsk, snippetKey, startSnippets } from "../tui/snippets.ts";
import { renderApp } from "../tui/render.ts";

const pane = { paneId: "%1", target: "0:1.1", session: "0", windowName: "w", command: "node", cwd: "/work/em-pi", focused: false, isOmp: true, agent: "omp", nested: false, busy: false, status: "idle", lastChange: Date.now() } as Pane;
const saved: Snippet[] = [
  { id: "a", text: "continue" },
  { id: "b", text: "run the em-pi tests", project: "em-pi" },
  { id: "c", text: "ship the other one", project: "other" },
  { id: "d", text: "first line\nsecond line" },
];

describe("saved messages in an open pane", () => {
  const posts: { path: string; body: unknown }[] = [];
  const dels: string[] = [];
  let list = saved;
  const make = () => {
    const api = new Api("http://x", null);
    const routes: Record<string, () => unknown> = {
      "/api/panes": () => [pane],
      "/api/gates": () => ({ gates: [] }),
      "/api/routines": () => ({ runs: [] }),
      "/api/panes/%251/screen": () => ({ lines: "hello" }),
      "/api/snippets": () => ({ snippets: list }),
    };
    api.get = (async (path: string) => routes[path.split("?")[0]!]?.() ?? { ok: true }) as typeof api.get;
    api.post = (async (path: string, body: unknown) => {
      posts.push({ path, body });
      return { ok: true };
    }) as typeof api.post;
    api.del = (async (path: string) => {
      dels.push(path);
      list = list.filter((s) => s.id !== decodeURIComponent(path.slice("/api/snippets/".length)));
      return { ok: true };
    }) as typeof api.del;
    return new App(api, () => ({ w: 120, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };
  const asPane = (app: App) => (app.mode.k === "pane" ? app.mode : undefined);

  test("only messages for every project or this pane's project are offered, and the picker wraps", () => {
    const box = startSnippets(saved, "em-pi")!;
    expect(box.list.map((s) => s.id)).toEqual(["a", "b", "d"]);
    snippetKey(box, "up");
    expect(box.sel).toBe(2);
    snippetKey(box, "tab");
    expect(box.sel).toBe(0);
    expect(snippetKey(box, "enter")).toEqual({ send: "continue" });
    expect(snippetKey(box, "i")).toEqual({ edit: "continue" });
    expect(snippetKey(box, "x")).toEqual({ drop: saved[0]! });
    expect(snippetKey(box, "esc")).toBe("cancel");
    expect(startSnippets([saved[2]!], "em-pi")).toBeNull();
    expect(dropAsk(saved[0]!)).toBe('Delete the saved message "continue"? (y/n)');
    expect(dropAsk(saved[3]!)).toBe('Delete the saved message "first line ⏎ second line"? (y/n)');
  });

  test("; shows one message with its place in the list, Enter sends it and nothing is sent before", async () => {
    posts.length = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", ";");
    expect(renderApp(app).join("\n")).toContain("Saved (1/3) › continue");
    await press(app, "down", "down");
    expect(renderApp(app).join("\n")).toContain("first line ⏎ second line");
    expect(posts).toEqual([]);
    await press(app, "up", "enter");
    expect(posts).toEqual([{ path: "/api/panes/%251/send", body: { text: "run the em-pi tests" } }]);
    expect(asPane(app)?.snip).toBeUndefined();
  });

  test("i puts the message in the message box to change, and Esc sends nothing", async () => {
    posts.length = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", ";", "i");
    expect(posts).toEqual([]);
    expect(asPane(app)?.typing).toBe("continue");
    await press(app, "esc", ";", "esc");
    expect(posts).toEqual([]);
    expect(asPane(app)?.snip).toBeUndefined();
  });

  test("with nothing saved for the project it says so and opens nothing", async () => {
    list = [saved[2]!];
    const app = make();
    await app.poll();
    await press(app, "enter", ";");
    expect(app.toast?.bad).toBe(true);
    expect(asPane(app)?.snip).toBeUndefined();
    list = saved;
  });

  test("x asks before the message goes, and n leaves it saved", async () => {
    dels.length = 0;
    list = saved;
    const app = make();
    await app.poll();
    await press(app, "enter", ";", "x");
    expect(app.mode.k).toBe("confirm");
    expect(app.mode.k === "confirm" ? app.mode.text : "").toContain('Delete the saved message "continue"');
    await press(app, "n");
    expect(dels).toEqual([]);
    expect(app.mode.k).toBe("pane");
    expect(renderApp(app).join("\n")).toContain("Saved (1/3) › continue");
    list = saved;
  });

  test("y removes it, the picker stays open one message earlier, and the server list is what shows", async () => {
    dels.length = 0;
    posts.length = 0;
    list = saved;
    const app = make();
    await app.poll();
    await press(app, "enter", ";", "down", "down", "x", "y");
    expect(dels).toEqual(["/api/snippets/d"]);
    expect(posts).toEqual([]);
    expect(app.mode.k).toBe("pane");
    expect(renderApp(app).join("\n")).toContain("Saved (2/2) › run the em-pi tests");
    expect(app.toast?.bad).not.toBe(true);
    list = saved;
  });

  test("deleting the last saved message closes the picker and says so", async () => {
    dels.length = 0;
    list = [saved[0]!, saved[2]!];
    const app = make();
    await app.poll();
    await press(app, "enter", ";", "x", "y");
    expect(dels).toEqual(["/api/snippets/a"]);
    expect(asPane(app)?.snip).toBeUndefined();
    expect(renderApp(app).join("\n")).toContain("nothing else is saved");
    list = saved;
  });
});
