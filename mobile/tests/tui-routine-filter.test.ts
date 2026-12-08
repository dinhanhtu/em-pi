import { describe, expect, test } from "bun:test";
import type { SessionRow } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { nextRoutineFilter, routineNames } from "../tui/routine-filter.ts";
import { renderApp } from "../tui/render.ts";
import { listedSessions } from "../tui/views.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const row = (id: string, title: string, routine?: string): SessionRow => ({ id, agent: "omp", project: "p", cwd: "/p", title: routine ? `[${routine}] ${title}` : title, routine, updated: 1, size: 1 }) as SessionRow;
const rows = [row("1", "fix", "daily"), row("2", "chat"), row("3", "build", "features"), row("4", "again", "daily")];

describe("o in Sessions", () => {
  test("the routines in the list come once each, newest first; the filter goes through them and back to all", () => {
    expect(routineNames(rows)).toEqual(["daily", "features"]);
    expect(nextRoutineFilter(rows, "")).toBe("[daily]");
    expect(nextRoutineFilter(rows, "[daily]")).toBe("[features]");
    expect(nextRoutineFilter(rows, "[features]")).toBe("");
    expect(nextRoutineFilter(rows, "typed by hand")).toBe("[daily]");
    expect(nextRoutineFilter([row("2", "chat")], "x")).toBe("x");
  });

  test("the filter narrows the list to that routine's sessions", () => {
    expect(listedSessions(rows, "[daily]").map((r) => r.id)).toEqual(["1", "4"]);
    expect(listedSessions(rows, "[features]").map((r) => r.id)).toEqual(["3"]);
  });

  const make = (list: SessionRow[]) => {
    const api = new Api("http://x", "t");
    api.get = (async (path: string) => ({ "/api/panes": [], "/api/gates": { gates: [] }, "/api/routines": { runs: [] }, "/api/sessions": { sessions: list } } as Record<string, unknown>)[path.split("?")[0]!] ?? { ok: true }) as typeof api.get;
    return new App(api, () => ({ w: 90, h: 20 }), () => {});
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };

  test("the key cycles through the routines on the screen, shows the filter, and says so when there are none", async () => {
    const app = make(rows);
    await press(app, "3");
    await app.loadSessions();
    expect(renderApp(app).map(plain).join("\n")).toContain("o: one routine's sessions");
    await press(app, "o");
    expect(app.filter.sessions).toBe("[daily]");
    const screen = renderApp(app).map(plain).join("\n");
    expect(screen).toContain("Filter: [daily]");
    expect(screen).not.toContain("chat");
    await press(app, "o", "o");
    expect(app.filter.sessions).toBe("");

    const none = make([row("2", "chat")]);
    await press(none, "3");
    await none.loadSessions();
    await press(none, "o");
    expect(none.filter.sessions).toBe("");
    expect(none.toast?.text).toContain("No routine");
  });
});
