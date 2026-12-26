import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { newPick, pickHint, pickKey } from "../tui/wording.ts";

const pane = { paneId: "%1", target: "0:1.1", session: "0", windowName: "w", command: "node", cwd: "/work/em-pi", focused: false, isOmp: true, agent: "omp", nested: false, busy: false, status: "idle", lastChange: Date.now() } as Pane;

describe("the tone row", () => {
  test("a digit picks that tone, Enter the last one, Esc leaves; u undoes only after a rewrite", () => {
    const p = newPick("formal");
    expect(pickKey(p, "2")).toEqual({ tone: "professional" });
    expect(pickKey(p, "9")).toEqual({ tone: "academic" });
    expect(pickKey(p, "enter")).toEqual({ tone: "formal" });
    expect(pickKey(p, "esc")).toBe("cancel");
    expect([pickKey(p, "0"), pickKey(p, "x"), pickKey(p, "u")]).toEqual(["stay", "stay", "stay"]);
    expect(pickKey(newPick("formal", "was"), "u")).toBe("undo");
    expect(pickHint(p)).not.toContain("undo");
    expect(pickHint(newPick("formal", "was"))).toContain("u undo");
  });
});

describe("Ctrl-T in a pane's message box", () => {
  const posts: { path: string; body?: any }[] = [];
  let reply: () => Promise<{ ok: boolean; text?: string }> = async () => ({ ok: true, text: "Please fix the bug." });
  const make = () => {
    const api = new Api("http://x", null);
    const routes: Record<string, () => unknown> = { "/api/panes": () => [pane], "/api/gates": () => ({ gates: [] }), "/api/routines": () => ({ runs: [] }), "/api/panes/%251/screen": () => ({ lines: "hello" }) };
    api.get = (async (path: string) => routes[path.split("?")[0]!]?.() ?? { ok: true }) as typeof api.get;
    api.post = (async (path: string, body?: unknown) => {
      posts.push({ path, body });
      return path === "/api/wording" ? reply() : { ok: true };
    }) as typeof api.post;
    return new App(api, () => ({ w: 80, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(8);
    }
  };
  const draft = (app: App) => (app.mode as { typing: string | null }).typing;
  const open = async (text: string) => {
    posts.length = 0;
    const app = make();
    await app.poll();
    await press(app, "enter", "i", ...text);
    return app;
  };

  test("a tone choice sends the draft to /api/wording and puts the answer in the box, not in the pane", async () => {
    const app = await open("pls fix teh bug");
    await press(app, "ctrl-t");
    const shown = renderApp(app).join("\n");
    expect(shown).toContain("1 neutral");
    expect(shown).toContain("9 academic"); // the second row: nine tones fit 80 columns
    await press(app, "8");
    expect(posts).toEqual([{ path: "/api/wording", body: { text: "pls fix teh bug", tone: "friendly" } }]);
    expect(draft(app)).toBe("Please fix the bug.");
    expect(renderApp(app).join("\n")).not.toContain("9 academic");
  });

  test("Ctrl-T then u brings the original back; Enter later repeats the last tone", async () => {
    const app = await open("hi");
    await press(app, "ctrl-t", "3");
    expect(draft(app)).toBe("Please fix the bug.");
    await press(app, "ctrl-t", "u");
    expect(draft(app)).toBe("hi");
    posts.length = 0;
    await press(app, "ctrl-t", "enter");
    expect(posts[0]?.body).toEqual({ text: "hi", tone: "simple" });
  });

  test("an empty box, Esc, and a helper that is down change nothing and send nothing to the pane", async () => {
    const empty = await open("");
    await press(empty, "ctrl-t");
    expect(empty.toast?.bad).toBe(true);
    expect(posts).toEqual([]);
    const app = await open("keep me");
    await press(app, "ctrl-t", "esc");
    expect(posts).toEqual([]);
    reply = async () => {
      throw new Error("wording: the helper is not running");
    };
    await press(app, "ctrl-t", "1");
    expect(draft(app)).toBe("keep me");
    expect(app.toast).toEqual({ text: "wording: the helper is not running", bad: true });
    reply = async () => ({ ok: true, text: "Please fix the bug." });
    expect(posts.some((p) => p.path.endsWith("/send"))).toBe(false);
  });
});
