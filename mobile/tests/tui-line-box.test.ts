import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { editRows } from "../tui/edit-rows.ts";
import { newEdit } from "../tui/line-edit.ts";
import { renderApp } from "../tui/render.ts";
import { parseKeys } from "../tui/term.ts";

describe("the box on screen", () => {
  test("the cursor sits on the character under it and the rows never pass the width", () => {
    const ed = newEdit("hello");
    ed.cur = 1;
    expect(editRows("hello", ed, 40)[0]).toContain("h\x1b[4me\x1b[24mllo");
    ed.mode = "normal";
    expect(editRows("hello", ed, 40)[0]).toContain("h\x1b[7me\x1b[27mllo");
    const long = "word ".repeat(30);
    const rows = editRows(long, { ...newEdit(long), cur: long.length }, 30);
    expect(rows.length).toBeLessThanOrEqual(5);
    expect(rows.every((r) => [...r.replace(/\x1b\[[0-9;]*m/g, "")].length <= 30)).toBe(true);
  });

  test("a visual selection is drawn reversed", () => {
    const ed = { ...newEdit("hello"), mode: "visual" as const, anchor: 1, cur: 3 };
    expect(editRows("hello", ed, 40)[0]).toContain("h\x1b[7me\x1b[27m\x1b[7ml\x1b[27m\x1b[7ml\x1b[27mo");
  });

  test("the terminal's Delete and Ctrl-arrow sequences get names", () => {
    expect(parseKeys("\x1b[3~\x1b[1;5D\x1b[1;5C")).toEqual(["delete", "ctrl-left", "ctrl-right"]);
  });
});

const pane = (paneId: string): Pane => ({ paneId, agent: "omp", name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;

async function open() {
  const sent: string[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [pane("%1")] : path.includes("/screen") ? { lines: "output" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body?: { text?: string }) => {
    if (path.endsWith("/send")) sent.push(body?.text ?? "");
    return { ok: true };
  }) as typeof api.post;
  const app = new App(api, () => ({ w: 100, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  await app.poll();
  await press("enter");
  await Bun.sleep(20);
  return { app, sent, press };
}

describe("in the text client", () => {
  test("a message edited with arrows and vim keys is what the pane receives", async () => {
    const { sent, press } = await open();
    await press("i", ..."helo wrld".split(""), "left", "left", "left", "o", "esc", "b", "b", "e", "i", "l", "esc", "A", "!", "enter");
    await Bun.sleep(20);
    expect(sent).toEqual(["hello world!"]);
  });

  test("the screen shows the mode and the cursor", async () => {
    const { app, press } = await open();
    await press("i", "a", "b", "esc");
    const raw = renderApp(app).join("\n");
    expect(raw).toContain("NORMAL");
    expect(raw).toContain("a\x1b[7mb\x1b[27m");
  });

  test("a yank in the box is kept for the next box", async () => {
    const { app, press } = await open();
    await press("i", "a", "b", "c", "esc", "0", "y", "w", "enter");
    await press("i", "x", "esc", "p");
    expect(app.mode.k === "pane" && app.mode.typing).toBe("xabc");
  });
});
