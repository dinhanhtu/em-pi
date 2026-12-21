import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api, ApiError } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { paneSession } from "../tui/pane-transcript.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (agent: Pane["agent"]): Pane => ({ paneId: "rx:a1b2c3", agent, name: "api work", cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;
const NO_SESSION = "This pane is not running omp, agy or Claude Code.";

function setup(agent: Pane["agent"] = "omp", cursor: number | null = 7) {
  const calls: string[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => {
    calls.push(path);
    if (path === "/api/panes") return [pane(agent)];
    if (path.includes("/screen")) return { lines: "raw screen line" };
    if (path.endsWith("/session")) {
      if (!agent) throw new ApiError(NO_SESSION);
      return { id: "s/1", project: "em-pi", agent };
    }
    if (path.startsWith("/api/sessions/s%2F1")) return { entries: [{ kind: "assistant", text: "**Done**: the fix is in" }], cursor };
    return { gates: [], runs: [] };
  }) as typeof api.get;
  const app = new App(api, () => ({ w: 80, h: 24 }), () => {});
  const press = async (...keys: string[]) => {
    // `key()` runs its handler off its own promise, and the fake API answers in microtasks: one event-loop turn settles it.
    for (const k of keys) {
      app.key(k);
      const { promise, resolve } = Promise.withResolvers<void>();
      setImmediate(resolve);
      await promise;
    }
  };
  return { app, calls, press };
}

describe("A pane's transcript", () => {
  test("the server's reason becomes a note instead of a throw", async () => {
    const no = { get: async () => Promise.reject(new ApiError(NO_SESSION)) } as unknown as Api;
    expect(await paneSession(no, "rx:a1b2c3")).toEqual({ note: NO_SESSION });
    const empty = { get: async () => ({ project: "em-pi" }) } as unknown as Api;
    expect(await paneSession(empty, "rx:a1b2c3")).toEqual({ note: "This pane has no session to read." });
    const found = { get: async () => ({ id: "s1", agent: "omp" }) } as unknown as Api;
    expect(await paneSession(found, "rx:a1b2c3")).toEqual({ id: "s1", agent: "omp" });
  });

  test("T reads the agent's session as Markdown and q returns to the screen as it is now", async () => {
    const { app, calls, press } = setup();
    await app.poll();
    await press("enter");
    const opened = app.mode;
    expect(opened.k).toBe("pane");
    await press("T");
    expect(app.mode.k).toBe("read");
    const shown = renderApp(app).map(plain).join("\n");
    expect(shown).toContain("api work · transcript");
    expect(shown).toContain("Done");
    expect(shown).toContain("the fix is in");
    expect(shown).toContain("o older"); // there is more above, as on any session page
    expect(shown).toContain("q back");
    expect(shown).not.toContain("p open pane"); // it is that pane's own conversation
    const screens = calls.filter((c) => c.includes("/screen")).length;
    await press("q");
    expect(app.mode).toBe(opened); // the same pane, so its scroll and find bar survive
    expect(calls.filter((c) => c.includes("/screen")).length).toBe(screens + 1); // and it shows what the agent did meanwhile
    expect(app.toast).toBeNull();
  });

  test("a session with nothing older says so and offers no o", async () => {
    const { app, press } = setup("claude", null);
    await app.poll();
    await press("enter", "T");
    const shown = renderApp(app).map(plain).join("\n");
    expect(shown).toContain("transcript");
    expect(shown).not.toContain("o older");
  });

  test("a shell pane has no transcript: no T in the hint, and the key says why", async () => {
    const { app, calls, press } = setup(null);
    app.showAll = true;
    await app.poll();
    await press("enter");
    expect(renderApp(app).map(plain).join("\n")).not.toContain("T transcript");
    await press("T");
    expect(app.mode.k).toBe("pane");
    expect(app.toast).toEqual({ text: "Only a pane running an agent has a transcript.", bad: true });
    expect(calls.some((c) => c.includes("/session"))).toBe(false);
  });
});