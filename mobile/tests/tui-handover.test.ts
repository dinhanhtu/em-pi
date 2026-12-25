import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { handoverTarget } from "../tui/handover.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (paneId: string, agent: Pane["agent"]): Pane => ({ paneId, agent, name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;

function setup(agent: Pane["agent"]) {
  const posts: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => {
    if (path === "/api/panes") return [pane("rx:a1b2c3", agent)];
    if (path.endsWith("/session")) return { id: "s1" };
    if (path.startsWith("/api/sessions/")) return { entries: [], cursor: null };
    return path.includes("/screen") ? { lines: "" } : { gates: [], runs: [] };
  }) as typeof api.get;
  api.post = (async (path: string, body: unknown) => (posts.push({ path, body }), { paneId: "%9" })) as typeof api.post;
  const app = new App(api, () => ({ w: 100, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  return { app, posts, press };
}

describe("Hand over from a pane's transcript", () => {
  test("targets follow the phone's list", () => {
    expect(handoverTarget("omp", 0)).toEqual({ to: "agy" });
    expect(handoverTarget("claude", 1)).toEqual({ to: "agy" });
    expect(handoverTarget("omp", 1)).toHaveProperty("refuse");
    expect(handoverTarget(null, 0)).toHaveProperty("refuse");
  });

  async function openTranscript(agent: Pane["agent"]) {
    const t = setup(agent);
    await t.app.poll();
    await t.press("enter");
    await t.press("T");
    await Bun.sleep(20);
    expect(t.app.mode.k).toBe("read");
    return t;
  }

  test("h in a rex pane's transcript asks, and n sends nothing", async () => {
    const { app, posts, press } = await openTranscript("omp");
    await press("h");
    expect(renderApp(app).map(plain).join("\n")).toContain("over to agy? (y/n)");
    await press("n");
    expect(posts).toEqual([]);
  });

  test("y starts the other agent from the session", async () => {
    const { posts, press } = await openTranscript("omp");
    await press("h", "y");
    expect(posts).toEqual([{ path: "/api/sessions/s1/handover", body: { to: "agy" } }]);
  });
});
