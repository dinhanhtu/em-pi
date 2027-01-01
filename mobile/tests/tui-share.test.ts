import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const LINK = "https://collab.ninosh.us/#abc123";
const pane = (paneId: string, extra: Partial<Pane>): Pane => ({ paneId, agent: "omp", isOmp: true, collabLink: null, name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false, ...extra }) as unknown as Pane;

async function open(p: Pane, fail?: string) {
  const calls: string[] = [];
  let shared = p;
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [shared] : path.includes("/screen") ? { lines: "hello" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string) => {
    calls.push(path);
    if (fail) throw new Error(fail);
    shared = { ...p, collabLink: null };
    return { ok: true };
  }) as typeof api.post;
  const app = new App(api, () => ({ w: 240, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  await app.poll();
  await press("enter");
  await Bun.sleep(20);
  return { app, calls, press };
}

/** What the clipboard escape sequence carries: the terminal is pretended to be one for the duration. */
async function copied(run: () => Promise<void>): Promise<string[]> {
  const out: string[] = [];
  const stdout = process.stdout as unknown as { isTTY: boolean; write: (s: string) => boolean };
  const was = { tty: stdout.isTTY, write: stdout.write, wl: process.env.WAYLAND_DISPLAY, x: process.env.DISPLAY };
  stdout.isTTY = true;
  stdout.write = (s: string) => (out.push(s), true);
  delete process.env.WAYLAND_DISPLAY;
  delete process.env.DISPLAY;
  try {
    await run();
  } finally {
    stdout.isTTY = was.tty;
    stdout.write = was.write;
    if (was.wl !== undefined) process.env.WAYLAND_DISPLAY = was.wl;
    if (was.x !== undefined) process.env.DISPLAY = was.x;
  }
  return out.filter((s) => s.startsWith("\x1b]52;c;")).map((s) => Buffer.from(s.slice(7, -1), "base64").toString());
}

describe("A shared omp session", () => {
  test("H copies the link of a shared rex pane and the key hints offer both actions", async () => {
    const { app, press } = await open(pane("rx:a1b2c3", { collabLink: LINK }));
    expect(renderApp(app).map(plain).join("\n")).toMatch(/H share link.*Z stop sharing/);
    expect(await copied(() => press("H"))).toEqual([LINK]);
    expect(app.toast).toEqual({ text: "Copied the shared-session link.", bad: false });
  });

  test("Z stops sharing only after y, and the list then no longer shows it as shared", async () => {
    const { app, calls, press } = await open(pane("rx:a1b2c3", { collabLink: LINK }));
    await press("Z", "n");
    expect(calls).toEqual([]);
    await press("Z");
    expect(renderApp(app).map(plain).join("\n")).toContain("Stop sharing this omp session?");
    await press("y");
    await Bun.sleep(20);
    expect(calls).toEqual(["/api/panes/rx%3Aa1b2c3/collab-stop"]);
    expect(app.toast).toEqual({ text: "Stopped sharing.", bad: false });
    expect(renderApp(app).map(plain).join("\n")).not.toContain("stop sharing");
  });

  test("a pane that is not shared says how to start, and a refused stop shows the server's words", async () => {
    const quiet = await open(pane("rx:a1b2c3", {}));
    expect(renderApp(quiet.app).map(plain).join("\n")).not.toContain("share link");
    expect(await copied(() => quiet.press("H"))).toEqual([]);
    expect(quiet.app.toast).toEqual({ text: "This pane is not shared: type /collab in it to start sharing.", bad: true });
    await quiet.press("Z");
    expect(quiet.calls).toEqual([]);
    expect(quiet.app.toast?.bad).toBe(true);

    const refused = await open(pane("%3", { collabLink: LINK }), "Failed to deliver the command to this session.");
    await refused.press("Z", "y");
    await Bun.sleep(20);
    expect(refused.app.toast).toEqual({ text: "Failed to deliver the command to this session.", bad: true });
  });
});
