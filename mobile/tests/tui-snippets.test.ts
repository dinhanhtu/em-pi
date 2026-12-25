import { describe, expect, test } from "bun:test";
import type { Pane, Snippet } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { addSaved, dropAsk, snipNewKey, snipNewPrompt, snippetKey, startSnippets } from "../tui/snippets.ts";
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
  const puts: { path: string; body: unknown }[] = [];
  const dels: string[] = [];
  let list = saved;
  let nextId = 10;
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
      if (path === "/api/snippets") {
        const b = body as { text: string; project?: string };
        const snip: Snippet = b.project ? { id: `n${nextId++}`, text: b.text, project: b.project } : { id: `n${nextId++}`, text: b.text };
        list = [...list, snip];
        return { ok: true, snippet: snip };
      }
      if (path === "/api/snippets/move") {
        const b = body as { id: string; by: -1 | 1 | "top" }; // the fake holds the list in order and refuses the moves the server refuses
        const i = list.findIndex((s) => s.id === b.id);
        const j = b.by === "top" ? 0 : i + b.by;
        if (i < 0 || j < 0 || j >= list.length || i === j) throw new Error("It cannot move that way.");
        const rows = [...list];
        if (b.by === "top") rows.unshift(...rows.splice(i, 1));
        else [rows[i], rows[j]] = [rows[j]!, rows[i]!];
        list = rows;
        return { ok: true, snippets: list };
      }
      return { ok: true };
    }) as typeof api.post;
    api.put = (async (path: string, body: unknown) => {
      puts.push({ path, body });
      const id = decodeURIComponent(path.slice("/api/snippets/".length));
      const b = body as { text: string }; // the fake server trusts what the client posts, as the post mock above does
      list = list.map((s) => (s.id === id ? { ...s, text: b.text } : s));
      return { ok: true, snippet: list.find((s) => s.id === id)! };
    }) as typeof api.put;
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
    expect(snippetKey(box, "n")).toEqual({ add: true });
    expect(snippetKey(box, "m")).toEqual({ fix: saved[0]! });
    expect(snippetKey(box, "K")).toEqual({ shift: saved[0]!, by: -1 });
    expect(snippetKey(box, "J")).toEqual({ shift: saved[0]!, by: 1 });
    expect(snippetKey(box, "T")).toEqual({ shift: saved[0]!, by: "top" });
    expect(snippetKey(box, "esc")).toBe("cancel");
    expect(startSnippets([saved[2]!], "em-pi")).toBeNull();
    const fix = { text: "keep", project: "", id: "a" };
    expect(snipNewPrompt(fix)).toBe("Change saved message \u203a keep");
    snipNewKey(fix, "backspace");
    snipNewKey(fix, "backspace");
    snipNewKey(fix, "backspace");
    expect(snipNewKey(fix, "backspace")).toBe("typing"); // emptied by hand
    expect(snipNewKey(fix, "enter")).toBe("cancel"); // an emptied edit writes nothing
    expect(dropAsk(saved[0]!)).toBe('Delete the saved message "continue"? (y/n)');
    expect(dropAsk(saved[3]!)).toBe('Delete the saved message "first line ⏎ second line"? (y/n)');
  });

  test("the new-message prompt edits one line, trims it, and saves nothing when it is empty", () => {
    const b = { text: "", project: "em-pi" };
    expect(snipNewKey(b, "enter")).toBe("cancel");
    snipNewKey(b, "s");
    snipNewKey(b, "h");
    snipNewKey(b, "i");
    snipNewKey(b, "p");
    snipNewKey(b, " ");
    snipNewKey(b, "b");
    snipNewKey(b, "backspace");
    expect(b.text).toBe("ship ");
    expect(snipNewKey(b, "esc")).toBe("cancel");
    expect(snipNewKey(b, "enter")).toEqual({ save: { text: "ship", project: "em-pi" } });
  });

  test("a new message with no project is kept for every project", async () => {
    const calls: { path: string; body: unknown }[] = [];
    const api = new Api("http://x", null);
    api.post = (async (path: string, body: unknown) => {
      calls.push({ path, body });
      return { ok: true, snippet: { id: "z", text: "ship it" } };
    }) as typeof api.post;
    api.get = (async () => ({ snippets: [] })) as typeof api.get;
    const r = await addSaved(api, { text: "ship it", project: "" });
    expect(calls).toEqual([{ path: "/api/snippets", body: { text: "ship it" } }]);
    expect(r.id).toBe("z");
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

  test("with nothing saved for the project, ; starts the first message instead of refusing", async () => {
    posts.length = 0;
    list = [saved[2]!];
    const app = make();
    await app.poll();
    await press(app, "enter", ";");
    expect(app.toast?.bad).not.toBe(true);
    expect(asPane(app)?.snip).toBeUndefined();
    expect(asPane(app)?.snipNew?.project).toBe("em-pi");
    await press(app, ...[..."ship it"], "enter");
    expect(posts).toEqual([{ path: "/api/snippets", body: { text: "ship it", project: "em-pi" } }]);
    expect(asPane(app)?.snipNew).toBeUndefined();
    expect(renderApp(app).join("\n")).toContain("Saved (1/1) › ship it");
    list = saved;
  });

  test("n at the picker types a new message, Enter keeps it for the pane's project, and the picker reopens on it", async () => {
    posts.length = 0;
    list = saved;
    const app = make();
    await app.poll();
    await press(app, "enter", ";", "n");
    expect(renderApp(app).join("\n")).toContain("New saved message for em-pi");
    expect(renderApp(app).join("\n")).toContain("Enter save"); // the bar shows the prompt's keys, split by the theme
    await press(app, ...[..."check the srs"], "enter");
    expect(posts).toEqual([{ path: "/api/snippets", body: { text: "check the srs", project: "em-pi" } }]);
    const back = renderApp(app).join("\n");
    expect(back).toContain("Saved (4/4) › check the srs");
    expect(back).toContain("n add"); // the picker's bar now lists the add key too
    await press(app, "enter");
    expect(posts[1]).toEqual({ path: "/api/panes/%251/send", body: { text: "check the srs" } });
    list = saved;
  });

  test("m rewrites the shown message on the server, and the picker reopens on it", async () => {
    puts.length = 0;
    posts.length = 0;
    list = saved;
    const app = make();
    await app.poll();
    await press(app, "enter", ";", "down");
    expect(renderApp(app).join("\n")).toContain("Saved (2/3)");
    await press(app, "m");
    expect(renderApp(app).join("\n")).toContain("Change saved message for em-pi \u203a run the em-pi tests");
    for (let i = 0; i < "run the em-pi tests".length; i++) await press(app, "backspace");
    await press(app, ...[..."rebuild the bundle"], "enter");
    expect(puts).toEqual([{ path: "/api/snippets/b", body: { text: "rebuild the bundle" } }]);
    expect(posts).toEqual([]); // nothing was added; the shown one was rewritten
    const back = renderApp(app).join("\n");
    expect(back).toContain("Saved (2/3) › rebuild the bundle");
    expect(back).toContain("m change it");
    await press(app, "enter");
    expect(posts).toEqual([{ path: "/api/panes/%251/send", body: { text: "rebuild the bundle" } }]);
    list = saved;
  });

  test("m refuses a message that runs over several lines and leaves the picker on it", async () => {
    puts.length = 0;
    list = saved;
    const app = make();
    await app.poll();
    await press(app, "enter", ";", "down", "down");
    await press(app, "m");
    expect(puts).toEqual([]);
    expect(app.toast?.bad).toBe(true);
    expect(app.toast?.text).toContain("several lines");
    expect(asPane(app)?.snipNew).toBeUndefined();
    expect(renderApp(app).join("\n")).toContain("Saved (3/3) › first line ⏎ second line");
    list = saved;
  });

  test("Esc at the prompt goes back to the picker and saves nothing", async () => {
    posts.length = 0;
    list = saved;
    const app = make();
    await app.poll();
    await press(app, "enter", ";", "n", "s", "esc");
    expect(posts).toEqual([]);
    expect(renderApp(app).join("\n")).toContain("Saved (1/3) › continue");
    list = saved;
  });

  test("J and K move the shown message, T puts it first, and the picker follows it", async () => {
    posts.length = 0;
    list = saved;
    const app = make();
    await app.poll();
    await press(app, "enter", ";");
    expect(renderApp(app).join("\n")).toContain("K/J move"); // the hint row lists the new keys
    await press(app, "J");
    expect(posts[0]).toEqual({ path: "/api/snippets/move", body: { id: "a", by: 1 } });
    expect(renderApp(app).join("\n")).toContain("Saved (2/3) \u203a continue");
    await press(app, "J"); // past "ship the other one", kept for another project: the list holds the whole order, this pane sees three
    expect(renderApp(app).join("\n")).toContain("Saved (2/3) \u203a continue");
    expect(app.toast?.text).toContain("another project");
    expect(app.toast?.bad).not.toBe(true);
    await press(app, "J");
    expect(renderApp(app).join("\n")).toContain("Saved (3/3) \u203a continue");
    await press(app, "K");
    expect(renderApp(app).join("\n")).toContain("Saved (2/3) \u203a continue");
    await press(app, "T");
    expect(list[0]!.id).toBe("a"); // the whole list, not just the shown ones: "continue" first again
    expect(renderApp(app).join("\n")).toContain("Saved (1/3) \u203a continue");
    await press(app, "K");
    expect(app.toast?.bad).toBe(true);
    expect(app.toast?.text).toContain("cannot move");
    expect(renderApp(app).join("\n")).toContain("Saved (1/3) \u203a continue"); // the picker stayed open on it
    await press(app, "enter");
    expect(posts.at(-1)).toEqual({ path: "/api/panes/%251/send", body: { text: "continue" } });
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
