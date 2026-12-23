import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { inProject, projectChips, projectNote, stepProject } from "../tui/project-filter.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const at = (id: string, cwd: string): Pane =>
  ({ paneId: id, agent: "omp", busy: false, status: "idle", ghost: null, name: id, cwd, pinnedAt: null, watching: false, lastChange: 0 }) as unknown as Pane;
const PANES = [at("a1", "/w/alpha"), at("b1", "/w/beta"), at("a2", "/w/alpha"), at("c1", "/x/gamma")];

function setup(panes: Pane[]) {
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? panes : path.includes("/screen") ? { lines: "screen" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async () => ({ ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 120, h: 24 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(0));
  };
  return { app, press };
}

describe("the Panes list narrowed to one project", () => {
  test("the walk goes through the projects by name and ends back at all of them", () => {
    const chips = projectChips(PANES, false);
    expect(chips.map((g) => g.title)).toEqual(["alpha", "beta", "gamma"]);
    expect(stepProject(chips, null, 1)).toBe("/w/alpha");
    expect(stepProject(chips, "/x/gamma", 1)).toBeNull();
    expect(stepProject(chips, null, -1)).toBe("/x/gamma");
    expect(stepProject(chips, "/w/alpha", -1)).toBeNull();
  });

  test("a project whose panes are gone shows the whole list, as the phone's chips do", () => {
    expect(inProject(PANES, "/w/alpha").map((p) => p.paneId)).toEqual(["a1", "a2"]);
    expect(inProject(PANES, "/w/closed")).toBe(PANES);
    expect(projectNote(projectChips(PANES, false), "/w/closed")).toBe("");
  });

  test("] picks a project and the list and footer show only it; Esc clears the search first, then the project", async () => {
    const { app, press } = setup(PANES);
    await app.poll();
    expect(plain(renderApp(app).join("\n"))).toContain("[ ] project");
    await press("]");
    const shown = plain(renderApp(app).join("\n"));
    expect(shown).toContain("Project: alpha (1 of 3)");
    expect(shown).toContain("a1");
    expect(shown).toContain("a2");
    expect(shown).not.toContain("b1");
    await press("/", "a", "2", "enter");
    expect(plain(renderApp(app).join("\n"))).toContain("Filter: a2 · Project: alpha (1 of 3)");
    await press("esc");
    expect(app.filter.panes).toBe("");
    expect(app.project).toBe("/w/alpha");
    await press("esc");
    expect(app.project).toBeNull();
    expect(plain(renderApp(app).join("\n"))).toContain("b1");
  });

  test("an open pane steps only through the picked project, and the cursor starts at its first pane", async () => {
    const { app, press } = setup(PANES);
    await app.poll();
    app.sel.panes = 3;
    await press("]", "enter");
    expect(app.mode).toMatchObject({ k: "pane", id: "a1" });
    await press("]");
    expect(app.mode).toMatchObject({ k: "pane", id: "a2" });
    await press("]");
    expect(app.mode).toMatchObject({ k: "pane", id: "a1" });
  });
});
