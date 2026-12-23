import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { findHits, hitAt, markRow, plainRow } from "../tui/find.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (): Pane =>
  ({ paneId: "rx:a1b2c3", agent: "omp", busy: false, status: "idle", ghost: null, name: null, cwd: "/w/em-pi", pinnedAt: null, watching: false }) as unknown as Pane;

/** 80 captured rows, with "token" near the top and in the newest output at the bottom. */
const screen = Array.from({ length: 80 }, (_, i) => (i === 70 ? "node 70 needs the new token" : i === 10 ? "earlier token note" : `line ${i + 1}`)).join("\n");

function setup(lines = screen) {
  const sent: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [pane()] : path.includes("/screen") ? { lines } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body: unknown) => (sent.push({ path, body }), { ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(0));
  };
  return { app, sent, press };
}

describe("finding text in a captured screen", () => {
  test("matches ignore case and colour codes, and a new query starts at its last match", () => {
    const rows = ["\x1b[32mGreen\x1b[0m here", "nothing", "a GREEN again"];
    expect(findHits(rows, "green").map((h) => [h.row, h.at])).toEqual([
      [0, 0],
      [2, 2],
    ]);
    expect(findHits(rows, "")).toEqual([]);
    const hits = findHits(rows, "green");
    expect(hitAt(hits, -1)).toEqual({ row: 2, at: 2 }); // where the newest output is
    expect(hitAt(hits, 0)).toEqual({ row: 0, at: 0 });
    expect(hitAt(hits, 9)).toEqual({ row: 2, at: 2 }); // a shorter screen after a poll: the last one, not nothing
    expect(plainRow(markRow(rows[0]!, "green", -1))).toBe("Green here");
  });

  test("the match is reversed without dropping the agent's colours, and a reset inside it re-arms the reverse", () => {
    const row = "\x1b[32mhello\x1b[0m \x1b[1mworld\x1b[0m";
    expect(markRow(row, "world", -1)).toBe("\x1b[32mhello\x1b[0m \x1b[1m\x1b[7mworld\x1b[27m\x1b[0m");
    const split = "\x1b[1mtok\x1b[0men here";
    expect(markRow(split, "token", -1)).toContain("\x1b[0m\x1b[7men");
    expect(plainRow(markRow(split, "token", -1))).toBe("token here");
    // Only the match being looked at is underlined as well as reversed.
    const two = "x x";
    expect(markRow(two, "x", 2)).toBe("\x1b[7mx\x1b[27m \x1b[7m\x1b[4mx\x1b[24m\x1b[27m");
  });

  test("in an open pane: / types, Enter keeps, n and N step with the screen scrolled to the match, Esc closes", async () => {
    const { app, sent, press } = setup();
    await app.poll();
    await press("enter");
    expect(app.mode.k).toBe("pane");

    await press("/");
    if (app.mode.k !== "pane") throw new Error("not in a pane");
    expect(app.mode.find).toEqual({ query: "", index: -1, typing: true });
    expect(plain(renderApp(app).join("\n"))).toContain("type to find");

    await press("t", "o", "k", "e", "n");
    const shown = renderApp(app);
    expect(plain(shown.join("\n"))).toContain("2/2");
    const newest = shown.find((l) => plain(l).includes("node 70 needs the new token"))!;
    expect(newest).toContain("\x1b[7m\x1b[4mtoken"); // the one being looked at
    const older = app.mode.k === "pane" ? app.mode : null;
    expect(older?.find?.typing).toBe(true);

    await press("enter"); // keep the matches and the screen where they are
    expect(older?.find).toEqual({ query: "token", index: -1, typing: false }); // still "the last one", so new output below stays in view

    await press("n"); // the next match, wrapping, near the top of the capture
    const up = renderApp(app).map(plain).join("\n");
    expect(up).toContain("1/2");
    expect(up).toContain("earlier token note");
    expect(up).not.toContain("node 70 needs the new token");
    const row = renderApp(app).find((l) => plain(l).includes("earlier token note"))!;
    expect(row).toContain("\x1b[7m\x1b[4mtoken");

    await press("N"); // and back to the newest one
    expect(renderApp(app).map(plain).join("\n")).toContain("node 70 needs the new token");

    expect(sent.filter((s) => String(s.path).endsWith("/key"))).toEqual([]); // n and N are the search's, not the pane's

    await press("esc");
    if (app.mode.k !== "pane") throw new Error("not in a pane");
    expect(app.mode.find).toBeUndefined();
    expect(plain(renderApp(app).join("\n"))).toContain("scroll │ i type"); // the usual hint is back
    await press("n"); // and now n goes to the pane again
    expect(sent).toEqual([{ path: "/api/panes/rx%3Aa1b2c3/key", body: { key: "n" } }]);
  });

  test("a query with no match says so and leaves the screen where it is", async () => {
    const { app, press } = setup();
    await app.poll();
    await press("enter");
    await press("g"); // top of the capture
    const from = app.mode.k === "pane" ? app.mode.from : -1;
    await press("/", "z", "z", "z");
    expect(plain(renderApp(app).join("\n"))).toContain("no match");
    if (app.mode.k !== "pane") throw new Error("not in a pane");
    expect(app.mode.from).toBe(from);
    await press("enter", "n"); // nothing to step to: still no match, and nothing sent to the pane
    expect(app.toast).toEqual({ text: "No match on this screen.", bad: true });
  });
});
describe("Backspace leaves a pane", () => {
  test("goes back to the list, but while typing a search it only deletes a letter", async () => {
    const { app, press } = setup();
    await app.poll();
    await press("enter");
    expect(app.mode.k).toBe("pane");
    await press("/", "a", "b", "backspace");
    expect(app.mode.k).toBe("pane");
    await press("esc", "backspace");
    expect(app.mode.k).toBe("list");
  });
});
