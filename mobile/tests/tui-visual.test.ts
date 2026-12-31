import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { JK_WINDOW_MS, moveVisual, osc52, selectedText, stripAnsi } from "../tui/visual.ts";

function makeApp() {
  const sent: Array<{ path: string; body: unknown }> = [];
  const api = {
    get: async () => ({ lines: "line 0\nline 1\nline 2\nline 3" }),
    post: async (path: string, body?: unknown) => {
      sent.push({ path, body });
      return { ok: true };
    },
  } as unknown as Api;
  const app = new App(api, () => ({ w: 80, h: 16 }), () => {});
  app.mode = {
    k: "pane",
    id: "%1",
    title: "demo",
    lines: ["\x1b[32mline 0\x1b[0m", "line 1", "line 2", "line 3"],
    typing: null,
    from: Number.MAX_SAFE_INTEGER,
  };
  return { app, sent };
}

describe("vim helpers", () => {
  test("stripAnsi removes SGR color codes and osc52 encodes UTF-8", () => {
    expect(stripAnsi("\x1b[32mhello\x1b[0m world")).toBe("hello world");
    expect(osc52("hi")).toBe(`\x1b]52;c;${Buffer.from("hi").toString("base64")}\x07`);
  });

  test("selectedText works forward and backward across lines", () => {
    const lines = ["\x1b[1ma\x1b[0m", "b", "c", "d"];
    expect(selectedText(lines, { anchor: 0, cursor: 2 })).toBe("a\nb\nc");
    expect(selectedText(lines, { anchor: 2, cursor: 0 })).toBe("a\nb\nc");
  });

  test("moveVisual clamps cursor to bounds", () => {
    const sel = { anchor: 2, cursor: 2 };
    moveVisual(sel, "j", 4, 3);
    expect(sel.cursor).toBe(3);
    moveVisual(sel, "j", 4, 3);
    expect(sel.cursor).toBe(3);
    moveVisual(sel, "g", 4, 3);
    expect(sel.cursor).toBe(0);
    moveVisual(sel, "G", 4, 3);
    expect(sel.cursor).toBe(3);
  });
});

describe("jk escape to normal mode", () => {
  test("quick jk drops the j and goes to the box's normal mode, keeping the message", async () => {
    const { app, sent } = makeApp();
    app.key("i");
    app.key("h");
    app.key("i");
    app.key("j");
    app.key("k");
    await Bun.sleep(10);
    expect(app.mode.k === "pane" && app.mode.typing).toBe("hi");
    expect(app.mode.k === "pane" && app.mode.ed?.mode).toBe("normal");
    expect(sent.length).toBe(0);
  });

  test("quick jk in an empty box leaves it", async () => {
    const { app } = makeApp();
    app.key("i");
    app.key("j");
    app.key("k");
    await Bun.sleep(10);
    expect(app.mode.k === "pane" && app.mode.typing).toBeNull();
  });

  test("slow j then k stays in insert mode", async () => {
    const { app } = makeApp();
    app.key("i");
    app.key("j");
    await Bun.sleep(JK_WINDOW_MS + 30);
    app.key("k");
    expect(app.mode.k === "pane" && app.mode.typing).toBe("jk");
  });

  test("j then space then k stays in insert mode", () => {
    const { app } = makeApp();
    app.key("i");
    app.key("j");
    app.key(" ");
    app.key("k");
    expect(app.mode.k === "pane" && app.mode.typing).toBe("j k");
  });
});

describe("visual line select and y copy", () => {
  test("V enters visual mode, k extends selection, render highlights, y copies and exits", async () => {
    const { app, sent } = makeApp();
    app.key("V");
    expect(app.mode.k === "pane" && app.mode.visual).toEqual({ anchor: 3, cursor: 3 });
    app.key("k");
    app.key("k");
    expect(app.mode.k === "pane" && app.mode.visual).toEqual({ anchor: 3, cursor: 1 });
    const frame = renderApp(app);
    expect(frame.some((row) => row.includes("\x1b[1;7m") && row.includes("line 1"))).toBe(true);
    expect(frame.some((row) => row.includes("VISUAL:"))).toBe(true);
    app.key("y");
    await Bun.sleep(10);
    expect(app.mode.k === "pane" && app.mode.visual).toBeUndefined();
    expect(app.toast?.text).toBe("Copied 3 lines.");
    expect(sent.length).toBe(0);
  });

  test("normal-mode y without visual selection still forwards key y", async () => {
    const { app, sent } = makeApp();
    app.key("y");
    await Bun.sleep(10);
    expect(sent).toEqual([{ path: "/api/panes/%251/key", body: { key: "y" } }]);
  });
});
