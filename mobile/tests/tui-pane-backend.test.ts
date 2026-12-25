import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { PANE_BACKEND_NOTICE, panesInProcess } from "../tui/pane-backend.ts";
import { renderApp } from "../tui/render.ts";

describe("In-process panes notice in the text client", () => {
  test("only a pty backend counts", () => {
    expect(panesInProcess({ panes: { backend: "pty" } })).toBe(true);
    expect(panesInProcess({ panes: { backend: "tmux" } })).toBe(false);
    expect(panesInProcess(undefined)).toBe(false);
    expect(panesInProcess({})).toBe(false);
  });

  const make = (system: unknown) => {
    const api = new Api("http://x", null);
    api.get = (async (path: string) => {
      if (path === "/api/system") {
        if (system === "fail") throw new Error("down");
        return system;
      }
      return path === "/api/panes" ? [] : { ok: true, gates: [], runs: [] };
    }) as typeof api.get;
    return new App(api, () => ({ w: 120, h: 20 }), () => {});
  };
  const screen = (app: App) => renderApp(app).join("\n").replace(/\x1b\[[0-9;]*m/g, "");

  test("the header says so when panes run in the dashboard", async () => {
    const app = make({ ok: true, panes: { backend: "pty" } });
    await app.poll();
    expect(screen(app)).toContain(PANE_BACKEND_NOTICE);
  });

  test("tmux, or a failed answer, shows nothing", async () => {
    for (const sys of [{ ok: true, panes: { backend: "tmux" } }, "fail"]) {
      const app = make(sys);
      await app.poll();
      expect(screen(app)).not.toContain(PANE_BACKEND_NOTICE);
    }
  });
});
