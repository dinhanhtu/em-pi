import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { goneNote } from "../tui/pane-gone.ts";

const pane = (id: string): Pane =>
  ({ paneId: id, agent: "omp", busy: false, status: "idle", ghost: null, name: id, cwd: `/w/${id}`, pinnedAt: null, lastChange: 0, watching: false }) as unknown as Pane;

/** A server whose screen read answers `screenError` once it is set, and whose pane list is `listed()`. */
function setup(listed: () => Pane[]) {
  const state = { screenError: "" };
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => {
    if (path === "/api/panes") return listed();
    if (path.includes("/screen")) {
      if (state.screenError) throw new Error(state.screenError);
      return { lines: "screen" };
    }
    return { gates: [], runs: [] };
  }) as typeof api.get;
  api.post = (async () => ({ ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 200, h: 20 }), () => {});
  return { app, state };
}

describe("a pane that closes while it is open", () => {
  test("only the server's gone and bad-address answers are taken for a closed pane", () => {
    expect(goneNote("Pane no longer exists.")).toContain("closed");
    expect(goneNote("Bad pane id.")).toContain("address");
    expect(goneNote("connection refused")).toBeNull();
  });

  test("an ended rex block leaves for the Panes list with the reason, and the list drops the pane", async () => {
    let panes = [pane("rx:abc12"), pane("a")];
    const { app, state } = setup(() => panes);
    await app.poll();
    app.key("enter");
    await Bun.sleep(0);
    expect(app.mode).toMatchObject({ k: "pane", id: "rx:abc12" });
    panes = [pane("a")];
    state.screenError = "Pane no longer exists.";
    await app.peek();
    await app.poll();
    expect(app.mode).toEqual({ k: "list" });
    expect(app.toast).toEqual({ text: goneNote("Pane no longer exists.") ?? "", bad: true });
    expect(app.panes.map((p) => p.paneId)).toEqual(["a"]);
  });

  test("any other failed read keeps the pane open and shows the error", async () => {
    const { app, state } = setup(() => [pane("rx:abc12")]);
    await app.poll();
    app.key("enter");
    await Bun.sleep(0);
    state.screenError = "connection refused";
    await app.peek();
    expect(app.mode).toMatchObject({ k: "pane", id: "rx:abc12" });
    expect(app.toast).toEqual({ text: "connection refused", bad: true });
  });
});
