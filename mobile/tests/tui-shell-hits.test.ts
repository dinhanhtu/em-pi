import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { shellHits, shellHitsNote } from "../tui/shell-hits.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (id: string, extra: Partial<Pane> = {}): Pane =>
  ({ paneId: id, agent: "omp", busy: false, status: "idle", ghost: null, name: id, cwd: "/w/" + id, pinnedAt: null, watching: false, lastChange: 0, ...extra }) as unknown as Pane;
// A rex block that `o` just opened: a shell prompt, no agent yet.
const PANES = [pane("rx:fresh", { agent: null, name: "fresh-build", cwd: "/w/fresh-build" }), pane("rx:agent", { name: "other", cwd: "/w/other" })];

function setup(panes: Pane[]) {
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? panes : path.includes("/screen") ? { lines: "screen" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async () => ({ ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 120, h: 30 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(0));
  };
  return { app, press };
}

describe("a pane search the Agents list answers with nothing but shell panes match", () => {
  test("it counts only where the phone offers the button", () => {
    expect(shellHits(PANES, false, "fresh", null, null, 0)).toBe(1);
    expect(shellHits(PANES, true, "fresh", null, null, 0)).toBe(0);
    expect(shellHits(PANES, false, "fresh", "/w", null, 0)).toBe(0);
    expect(shellHits(PANES, false, "fresh", null, "needs", 0)).toBe(0);
    expect(shellHits(PANES, false, "fresh", null, null, 1)).toBe(0);
    expect(shellHits(PANES, false, "  ", null, null, 0)).toBe(0);
    expect(shellHits(PANES, false, "nothing like it", null, null, 0)).toBe(0);
    expect(shellHitsNote(2)).toContain("2 shell panes match");
  });

  test("the screen says so, a shows the pane, and a search that matches nothing keeps the plain answer", async () => {
    const { app, press } = setup(PANES);
    await app.poll();
    app.filter.panes = "fresh";
    const empty = plain(renderApp(app).join("\n"));
    expect(empty).toContain("No matching panes.");
    expect(empty).toContain("1 shell pane matches: press a to show it.");
    await press("a");
    const shown = plain(renderApp(app).join("\n"));
    expect(shown).toContain("fresh-build");
    expect(shown).not.toContain("press a to show");
    await press("a");
    app.filter.panes = "zzz";
    expect(plain(renderApp(app).join("\n"))).not.toContain("press a to show");
  });
});
