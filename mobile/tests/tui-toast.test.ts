import { expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const make = (w: number) => {
  const api = new Api("http://x", null);
  api.get = (async () => []) as typeof api.get;
  return new App(api, () => ({ w, h: 16 }), () => {});
};

test("a long notice is shown whole over several rows, the screen keeps its height, and the hints stay last", () => {
  const app = make(40);
  const quiet = renderApp(app);
  app.toast = { text: "Lost the connection to the server (it may be restarting). Try again in a few seconds.", bad: true };
  const rows = renderApp(app).map(plain);
  expect(rows).toHaveLength(quiet.length);
  expect(rows.join(" ").replace(/\s+/g, " ")).toContain("Try again in a few seconds.");
  expect(rows.findIndex((r) => r.includes("✗"))).toBeLessThan(rows.findIndex((r) => r.includes("Try again")));
  expect(rows.at(-1)).toBe(plain(quiet.at(-1)!));
  expect(rows.every((r) => [...r].length <= 40)).toBe(true);
});

test("a notice that does not fit three rows ends in an ellipsis", () => {
  const app = make(24);
  app.toast = { text: "word ".repeat(30), bad: false };
  expect(renderApp(app).map(plain).join("\n")).toContain("…");
});
