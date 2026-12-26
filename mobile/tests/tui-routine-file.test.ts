import { describe, expect, test } from "bun:test";
import type { RoutineRun } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { routineFileLines } from "../tui/routine-file.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const yaml = "# every morning\nname: daily\nsteps:\n\t- id: scan\n";
const run = { routine: "daily", key: "k", status: "failed", manual: false, started: "2026-12-10T10:00:00Z", finished: "2026-12-10T10:20:00Z", error: null, steps: [] } as unknown as RoutineRun;

describe("a routine's file in the text client", () => {
  test("lines are headed by the name and count, a tab is narrowed, and no row runs past the width", () => {
    const state = { routine: "daily", file: "/f.yml", yaml, saved: yaml, from: 0 };
    const out = routineFileLines(state, 12).map(plain);
    expect(routineFileLines(state, 80).map(plain)[0]).toBe("daily · 4 lines");
    expect(routineFileLines({ ...state, yaml: `${yaml}x\n` }, 80).map(plain)[0]).toBe("daily · 5 lines · edited, not saved");
    expect(out[2]).toBe("# every mor…");
    expect(out[5]).toBe("  - id: scan");
    expect(out.every((l) => [...l].length <= 12)).toBe(true);
  });

  const make = (known: object[]) => {
    const api = new Api("http://x", "t");
    const asked: string[] = [];
    api.get = (async (path: string) => {
      asked.push(path);
      return ({ "/api/panes": [], "/api/gates": { gates: [] }, "/api/routines": { runs: [run], known }, "/api/routine-file": { ok: true, yaml } } as Record<string, unknown>)[path.split("?")[0]!] ?? { ok: true };
    }) as typeof api.get;
    return { app: new App(api, () => ({ w: 80, h: 20 }), () => {}), asked };
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };

  test("v in a routine's flow reads its file by path, and q returns to the flow", async () => {
    const { app, asked } = make([{ name: "daily", file: "/home/x/.em/routines/daily.yml", plan: [] }]);
    await app.poll();
    await press(app, "2", "f", "v");
    expect(asked).toContain("/api/routine-file?file=%2Fhome%2Fx%2F.em%2Froutines%2Fdaily.yml");
    expect(renderApp(app).map(plain).join("\n")).toContain("name: daily");
    await press(app, "q");
    expect(app.mode.k).toBe("flow");
  });

  const makeEditing = (edited: string, check: (body: unknown) => unknown = () => ({ ok: true, summary: "2 steps" })) => {
    const { app } = make([{ name: "daily", file: "/f.yml", plan: [] }]);
    const sent: { method: string; path: string; body: unknown }[] = [];
    app.api.post = (async (path: string, body: unknown) => {
      sent.push({ method: "POST", path, body });
      return check(body);
    }) as typeof app.api.post;
    app.api.put = (async (path: string, body: unknown) => (sent.push({ method: "PUT", path, body }), { ok: true })) as typeof app.api.put;
    app.edit = async () => edited;
    return { app, sent };
  };

  test("e edits the file, the server checks it, and w saves exactly what was checked; q then leaves", async () => {
    const { app, sent } = makeEditing("name: daily\n");
    await app.poll();
    await press(app, "2", "f", "v", "e");
    expect(sent).toEqual([{ method: "POST", path: "/api/routine-file/check", body: { file: "/f.yml", yaml: "name: daily\n" } }]);
    expect(app.toast).toEqual({ text: "Checked: 2 steps. w saves it.", bad: false });
    await press(app, "q");
    expect(app.mode.k).toBe("routineFile"); // unsaved edits are not dropped by a stray q
    expect(app.toast?.bad).toBe(true);
    await press(app, "w");
    expect(sent[1]).toEqual({ method: "PUT", path: "/api/routine-file", body: { file: "/f.yml", yaml: "name: daily\n" } });
    await press(app, "w");
    expect(app.toast?.text).toBe("Nothing to save.");
    await press(app, "q");
    expect(app.mode.k).toBe("flow");
  });

  test("a check the server refuses keeps the text for another edit, and Q leaves without saving", async () => {
    const { app, sent } = makeEditing("bad", () => {
      throw new Error("The name has to stay daily.");
    });
    await app.poll();
    await press(app, "2", "f", "v", "e");
    expect(app.toast).toEqual({ text: "The name has to stay daily. e edits it again.", bad: true });
    expect(renderApp(app).map(plain).join("\n")).toContain("edited, not saved");
    await press(app, "Q");
    expect(app.mode.k).toBe("flow");
    expect(sent.some((s) => s.method === "PUT")).toBe(false);
  });

  test("an editor that leaves the text as it was changes nothing", async () => {
    const { app, sent } = makeEditing(yaml);
    await app.poll();
    await press(app, "2", "f", "v", "e");
    expect(app.toast?.text).toBe("No change.");
    expect(sent).toEqual([]);
  });

  test("a routine whose file is not listed says so and stays on the flow", async () => {
    const { app } = make([{ name: "daily", plan: [] }]);
    await app.poll();
    await press(app, "2", "f", "v");
    expect(app.toast?.bad).toBe(true);
    expect(app.mode.k).toBe("flow");
  });
});
