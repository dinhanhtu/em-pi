import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { ALIBABA } from "../web/src/modelLogic.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { narrowNote, narrowPanes, stepNarrow } from "../tui/pane-narrow.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (id: string, extra: Partial<Pane> = {}): Pane =>
  ({ paneId: id, agent: "omp", busy: false, status: "idle", ghost: null, name: id, cwd: "/w/" + id, pinnedAt: null, watching: false, lastChange: 0, ...extra }) as unknown as Pane;
const PANES = [
  pane("rx:waits", { status: "attention" }),
  pane("rx:offer", { ghost: "run the tests" }),
  pane("rx:qwen", { context: { provider: ALIBABA } as Pane["context"] }),
  pane("plain"),
];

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

describe("the Panes list narrowed to the phone's chips", () => {
  test("each chip keeps the panes the phone's chip keeps, and a busy pane's suggestion does not count", () => {
    expect(narrowPanes(PANES, "needs").map((p) => p.paneId)).toEqual(["rx:waits"]);
    expect(narrowPanes(PANES, "suggested").map((p) => p.paneId)).toEqual(["rx:offer"]);
    expect(narrowPanes(PANES, "alibaba").map((p) => p.paneId)).toEqual(["rx:qwen"]);
    expect(narrowPanes([pane("b", { ghost: "x", busy: true })], "suggested")).toEqual([]);
    expect(narrowPanes(PANES, null)).toHaveLength(4);
    expect(narrowNote(PANES, "needs")).toBe("Needs you · 1");
  });

  test("the walk skips chips with no panes, keeps one that is on, and ends with none", () => {
    const some = [pane("a", { status: "attention" }), pane("b", { context: { provider: ALIBABA } as Pane["context"] })];
    expect(stepNarrow(some, null)).toBe("needs");
    expect(stepNarrow(some, "needs")).toBe("alibaba");
    expect(stepNarrow(some, "alibaba")).toBeNull();
    expect(stepNarrow([pane("c")], null)).toBeNull();
    expect(stepNarrow([pane("c")], "needs")).toBeNull();
    expect(stepNarrow([pane("c", { context: { provider: ALIBABA } as Pane["context"] })], "needs")).toBe("alibaba");
  });

  test("f narrows the list and footer, a pane stepped to stays inside the chip, and Esc clears it", async () => {
    const { app, press } = setup(PANES);
    await app.poll();
    await press("f");
    const shown = plain(renderApp(app).join("\n"));
    expect(shown).toContain("Needs you · 1");
    expect(shown).toContain("rx:waits");
    expect(shown).not.toContain("rx:offer");
    await press("f");
    expect(plain(renderApp(app).join("\n"))).toContain("Suggested · 1");
    await press("f", "f");
    expect(app.narrow).toBeNull();
    expect(plain(renderApp(app).join("\n"))).toContain("rx:offer");
    await press("f", "esc");
    expect(app.narrow).toBeNull();
  });

  test("a chip that goes empty while on says so instead of the generic empty list", async () => {
    const { app, press } = setup([pane("rx:waits", { status: "attention" })]);
    await app.poll();
    await press("f");
    app.panes = [pane("rx:waits")];
    expect(plain(renderApp(app).join("\n"))).toContain("Nothing needs you right now.");
  });
});
