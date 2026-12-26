import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const rex = { paneId: "rx:a1b2c3", agent: "omp", name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false, lastChange: 0, runStart: null } as unknown as Pane;

async function title(pane: Pane): Promise<string> {
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [pane] : path.includes("/screen") ? { lines: "log" } : { gates: [], runs: [] })) as typeof api.get;
  const app = new App(api, () => ({ w: 100, h: 20 }), () => {});
  await app.poll();
  app.key("enter");
  await Bun.sleep(30);
  return plain(renderApp(app).find((l) => plain(l).includes("▎")) ?? "");
}

describe("The status in an open rex pane's title", () => {
  test("a working agent says how long its run has gone", async () => {
    const head = await title({ ...rex, status: "working", runStart: Date.now() - 5 * 60_000 } as Pane);
    expect(head).toContain("working · running 5 min");
  });

  test("a pane that waits on you says so, and an idle one says how long it has been quiet", async () => {
    expect(await title({ ...rex, status: "attention" } as Pane)).toContain("needs you · answer below");
    expect(await title({ ...rex, lastChange: Date.now() - 2 * 3600_000 } as Pane)).toContain("idle · quiet for 2h");
  });

  test("a shell pane has no agent status to show", async () => {
    const head = await title({ ...rex, agent: null } as Pane);
    expect(head).not.toMatch(/idle|working|needs you/);
  });
});
