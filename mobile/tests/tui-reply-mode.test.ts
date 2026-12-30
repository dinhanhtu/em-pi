import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { nextMode, sentText } from "../tui/reply-mode.ts";

const base = { target: "0:1.1", session: "0", windowName: "w", command: "node", cwd: "/work/em-pi", focused: false, nested: false, busy: false, status: "idle", lastChange: Date.now() };
const agentPane = { ...base, paneId: "rx:a1", isOmp: true, agent: "omp" } as Pane;
const shellPane = { ...base, paneId: "rx:s1", isOmp: false, agent: null } as unknown as Pane;

describe("the answer style steps", () => {
  test("none, then the phone's three styles in turn, then none again", () => {
    expect([undefined, "explain", "chat", "routine"].map((m) => nextMode(m as never))).toEqual(["explain", "chat", "routine", undefined]);
  });

  test("a message goes untouched with no style; a command is never tagged", () => {
    expect(sentText("fix it", undefined)).toBe("fix it");
    expect(sentText("fix it", "routine")).toStartWith("[mode: routine");
    expect(sentText("/compact", "routine")).toBe("/compact");
  });
});

describe("Ctrl-O in a pane's message box", () => {
  const posts: { path: string; body?: any }[] = [];
  const make = (p: Pane) => {
    const api = new Api("http://x", null);
    const routes: Record<string, () => unknown> = { "/api/panes": () => [p], "/api/gates": () => ({ gates: [] }), "/api/routines": () => ({ runs: [] }) };
    api.get = (async (path: string) => routes[path.split("?")[0]!]?.() ?? { ok: true, lines: "hello" }) as typeof api.get;
    api.post = (async (path: string, body?: unknown) => (posts.push({ path, body }), { ok: true })) as typeof api.post;
    return new App(api, () => ({ w: 100, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(8);
    }
  };
  const open = async (p: Pane, text: string) => {
    posts.length = 0;
    const app = make(p);
    await app.poll();
    await press(app, "enter", "i", ...text);
    return app;
  };

  test("the chosen style is shown in the box's hint and goes in front of the message sent from a rex pane", async () => {
    const app = await open(agentPane, "ship it");
    expect(renderApp(app).join("\n")).toContain("^O style");
    await press(app, "ctrl-o", "ctrl-o", "ctrl-o");
    expect(renderApp(app).join("\n")).toContain("\u25b2 Routine (^O)");
    await press(app, "enter");
    const sent = posts.find((p) => p.path.endsWith("/send"));
    expect(sent?.path).toBe("/api/panes/rx%3Aa1/send");
    expect(sent?.body.text).toStartWith("[mode: routine");
    expect(sent?.body.text).toEndWith("ship it");
  });

  test("a pane never given a style sends what was typed, and a third press clears the choice", async () => {
    const app = await open(agentPane, "plain");
    await press(app, "enter");
    expect(posts.find((p) => p.path.endsWith("/send"))?.body).toEqual({ text: "plain" });
    const again = await open(agentPane, "plain");
    await press(again, "ctrl-o", "ctrl-o", "ctrl-o", "ctrl-o", "enter");
    expect(posts.find((p) => p.path.endsWith("/send"))?.body).toEqual({ text: "plain" });
  });

  test("a shell pane has no answer style: its hint does not offer Ctrl-O and pressing it says nothing", async () => {
    const app = await open(shellPane, "ls");
    expect(renderApp(app).join("\n")).not.toContain("^O style");
    await press(app, "ctrl-o");
    expect(app.toast).toBeNull();
  });
});
