import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { screenRows } from "../tui/screen-tail.ts";

const CAPTURE = "$ ls\nfile\n$ \n\n  \n\x1b[0m\n";
const pane = (agent: Pane["agent"]): Pane => ({ paneId: "rx:a1b2c3", agent, name: null, cwd: "/w/em-pi", status: "idle", busy: false, ghost: null, pinnedAt: null, watching: false, lastChange: 0 }) as unknown as Pane;

async function open(p: Pane) {
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [p] : path.includes("/screen") ? { lines: CAPTURE } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async () => ({ ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 120, h: 20 }), () => {});
  await app.poll();
  app.showAll = true;
  app.key("enter");
  await Bun.sleep(10);
  return app.mode as { k: string; lines: string[] };
}

describe("the rows of an open pane's screen", () => {
  test("a shell's empty tail is dropped so the prompt is the last row, and an agent's rows stay", () => {
    expect(screenRows(CAPTURE, null)).toEqual(["$ ls", "file", "$ "]);
    expect(screenRows(CAPTURE, "omp")).toEqual(CAPTURE.split("\n"));
  });

  test("a rex block at its shell opens on the prompt line, an agent block as captured", async () => {
    expect((await open(pane(null))).lines.at(-1)).toBe("$ ");
    expect((await open(pane("omp"))).lines).toEqual(CAPTURE.split("\n"));
  });
});
