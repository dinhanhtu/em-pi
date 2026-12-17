import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { paneSuggestion, sendSuggestion } from "../tui/suggest.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (ghost: string | null, busy = false): Pane =>
  ({ paneId: "rx:a1b2c3", agent: "omp", busy, status: busy ? "working" : "idle", ghost, name: null, cwd: "/w/em-pi", pinnedAt: null, watching: false }) as unknown as Pane;

function setup(panes: Pane[]) {
  const sent: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? panes : path.includes("/screen") ? { lines: "the agent's screen" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body: unknown) => (sent.push({ path, body }), { ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(0));
  };
  return { app, sent, press };
}

describe("the message an agent suggests", () => {
  test("only an idle agent that offers one, without the mode note it carries", () => {
    expect(paneSuggestion(pane("[mode: chat, under 100 words] run the tests"))).toBe("run the tests");
    expect(paneSuggestion(pane("● Chat run the tests"))).toBe("run the tests"); // omp's own chip, as its input box shows it
    expect(paneSuggestion(pane("  "))).toBeNull();
    expect(paneSuggestion(pane(null))).toBeNull();
    expect(paneSuggestion(pane("run the tests", true))).toBeNull(); // a busy agent's box is its own
    expect(paneSuggestion(undefined)).toBeNull();
  });

  test("it is sent to the pane's own send route, and the reply says what went", async () => {
    const api = new Api("http://x", "t");
    let at = "";
    api.post = (async (path: string) => ((at = path), { ok: true })) as typeof api.post;
    expect(await sendSuggestion(api, "rx:a1b2c3", "run the tests")).toBe("Sent: run the tests");
    expect(at).toBe("/api/panes/rx%3Aa1b2c3/send");
  });

  test("an open pane offers it under the screen, below nothing but the box, and s sends it", async () => {
    const { app, sent, press } = setup([pane("[mode: chat, under 100 words] run the tests")]);
    await app.poll();
    await press("enter");
    const shown = renderApp(app).map(plain);
    expect(shown.join("\n")).toContain("run the tests · s sends it");
    expect(shown.join("\n")).toContain("the agent's screen");
    await press("s");
    expect(sent).toEqual([{ path: "/api/panes/rx%3Aa1b2c3/send", body: { text: "run the tests" } }]);
    expect(app.toast).toEqual({ text: "Sent: run the tests", bad: false });
  });

  test("s with nothing suggested sends nothing, and a letter still opens the message box", async () => {
    const { app, sent, press } = setup([pane(null)]);
    await app.poll();
    await press("enter");
    expect(renderApp(app).map(plain).join("\n")).not.toContain("s sends it");
    await press("s");
    expect(sent).toEqual([]);
    await press("i");
    if (app.mode.k === "pane") expect(app.mode.typing).toBe("");
  });
});