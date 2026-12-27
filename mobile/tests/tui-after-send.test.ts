import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { afterSendTarget, cycleAfterSend } from "../tui/after-send.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const at = (id: string): Pane =>
  ({ paneId: id, agent: "omp", busy: false, status: "idle", ghost: null, name: id, cwd: `/w/${id}`, pinnedAt: null, watching: false }) as unknown as Pane;

function setup(panes: Pane[], fail = false) {
  const api = new Api("http://x", "t");
  const sent: string[] = [];
  api.get = (async (path: string) => (path === "/api/panes" ? panes : path.includes("/screen") ? { lines: "screen" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string) => {
    if (fail) throw new Error("refused");
    sent.push(path);
    return { ok: true };
  }) as typeof api.post;
  const app = new App(api, () => ({ w: 300, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(0));
  };
  return { app, press, sent };
}

describe("back or next after a send", () => {
  test("the target follows the phone's rule: nothing, the list, the next pane, and the list again after the last", () => {
    const ids = ["a", "b", "c"];
    expect(afterSendTarget("stay", ids, "a")).toBeNull();
    expect(afterSendTarget("back", ids, "a")).toBe("list");
    expect(afterSendTarget("next", ids, "a")).toEqual({ pane: "b" });
    expect(afterSendTarget("next", ids, "c")).toBe("list");
    expect(afterSendTarget("next", ids, "gone")).toBe("list");
    expect(cycleAfterSend("next")).toBe("stay");
  });

  test("by default a sent message leaves the pane open", async () => {
    const { app, press, sent } = setup([at("a"), at("b")]);
    await app.poll();
    await press("enter", "i", "h", "i", "enter");
    expect(sent).toEqual(["/api/panes/a/send"]);
    expect(app.mode).toMatchObject({ k: "pane", id: "a" });
  });

  test("B cycles the setting, shows it in the hint, and Back returns to the list after a send", async () => {
    const { app, press, sent } = setup([at("a"), at("b")]);
    await app.poll();
    await press("enter");
    expect(plain(renderApp(app).join("\n"))).toContain("B after send: stay");
    await press("B");
    expect(plain(renderApp(app).join("\n"))).toContain("B after send: back");
    await press("i", "h", "i", "enter");
    expect(sent).toEqual(["/api/panes/a/send"]);
    expect(app.mode).toMatchObject({ k: "list" });
  });

  test("Next opens the following pane with the cursor on it, and the last pane goes to the list", async () => {
    const { app, press } = setup([at("a"), at("b")]);
    await app.poll();
    await press("enter", "B", "B", "i", "x", "enter");
    expect(app.mode).toMatchObject({ k: "pane", id: "b" });
    expect(app.sel.panes).toBe(1);
    await press("i", "y", "enter");
    expect(app.mode).toMatchObject({ k: "list" });
  });

  test("a send the server refused keeps the pane open", async () => {
    const { app, press } = setup([at("a"), at("b")], true);
    await app.poll();
    await press("enter", "B", "i", "x", "enter");
    expect(app.mode).toMatchObject({ k: "pane", id: "a" });
  });
});
