import { describe, expect, test } from "bun:test";
import type { Pane, Snippet } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { snippetKey, startSnippets } from "../tui/snippets.ts";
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
    return new App(api, () => ({ w: 120, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };

  test("only messages for every project or this pane's project are offered, and the picker wraps", () => {
    const box = startSnippets(saved, "em-pi")!;
    expect(box.list.map((s) => s.id)).toEqual(["a", "b", "d"]);
    snippetKey(box, "up");
    expect(box.sel).toBe(2);
    snippetKey(box, "tab");
    expect(box.sel).toBe(0);
    expect(snippetKey(box, "enter")).toEqual({ send: "continue" });
    expect(snippetKey(box, "i")).toEqual({ edit: "continue" });
    expect(snippetKey(box, "esc")).toBe("cancel");
    expect(startSnippets([saved[2]!], "em-pi")).toBeNull();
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
    expect((app.mode as { snip?: unknown }).snip).toBeUndefined();
  });

  test("i puts the message in the message box to change, and Esc sends nothing", async () => {
    posts.length = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", ";", "i");
    expect(posts).toEqual([]);
    expect((app.mode as { typing: string | null }).typing).toBe("continue");
    await press(app, "esc", ";", "esc");
    expect(posts).toEqual([]);
    expect((app.mode as { snip?: unknown }).snip).toBeUndefined();
  });

  test("with nothing saved for the project it says so and opens nothing", async () => {
    list = [saved[2]!];
    const app = make();
    await app.poll();
    await press(app, "enter", ";");
    expect(app.toast?.bad).toBe(true);
    expect((app.mode as { snip?: unknown }).snip).toBeUndefined();
    list = saved;
  });
});
