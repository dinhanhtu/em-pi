import { expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { hintRows } from "../tui/hint-rows.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");

test("a hint breaks between phrases, never inside one", () => {
  const rows = hintRows("↑↓ move · Enter open · Tab switch · r refresh · q quit", 30);
  expect(rows.every((r) => [...r].length <= 29)).toBe(true);
  expect(rows.join(" · ")).toBe("↑↓ move · Enter open · Tab switch · r refresh · q quit");
  expect(hintRows("q quit", 80)).toEqual(["q quit"]);
});

test("the Git hint is shown whole at 80 columns and the screen keeps its height", async () => {
  const api = new Api("http://x", null);
  api.get = (async () => []) as typeof api.get;
  const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
  app.mode = { k: "git", id: "p1", title: "proj", text: "", from: 0, at: 0, sel: 0 } as never;
  const rows = renderApp(app).map(plain);
  expect(rows).toHaveLength(20);
  expect(rows.join("\n")).toContain("p/P/f sync");
  expect(rows.every((r) => [...r].length <= 80)).toBe(true);
});
