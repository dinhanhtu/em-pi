import { describe, expect, test } from "bun:test";
import type { OpenSession, Pane, SessionRow } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { canResume, resumeAsk } from "../tui/resume-read.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (paneId: string, over: Partial<Pane> = {}): Pane => ({ paneId, agent: "omp", busy: false, status: "idle", name: null, cwd: "/w/em-pi", pinnedAt: null, watching: false, ...over }) as unknown as Pane;
const row: SessionRow = { id: "s1", agent: "omp", project: "em-pi", cwd: "/w/em-pi", title: "fix the poll", updated: Date.now(), size: 1 };

/** A simulated server: the rex pane exists only once the resume was posted, as a window started on request would. */
function setup(open: OpenSession[] = []) {
  const posts: { path: string; body: unknown }[] = [];
  let started = false;
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => {
    if (path === "/api/panes") return started ? [pane("rx:abc123", { name: "em-pi" })] : [];
    if (path === "/api/sessions/open") return { sessions: open };
    if (path.startsWith("/api/sessions?")) return { sessions: [row] };
    if (path.startsWith("/api/sessions/")) return { entries: [], cursor: null };
    return path.includes("/screen") ? { lines: "rex screen" } : { gates: [], runs: [] };
  }) as typeof api.get;
  api.post = (async (path: string, body: unknown) => (posts.push({ path, body }), (started = true), { paneId: "rx:abc123" })) as typeof api.post;
  const app = new App(api, () => ({ w: 140, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(10));
  };
  const screen = () => renderApp(app).map(plain).join("\n");
  return { app, posts, press, screen };
}

async function readSession(open: OpenSession[] = []) {
  const t = setup(open);
  await t.app.poll();
  t.app.tab = "sessions";
  await t.app.loadSessions();
  await t.press("enter");
  await Bun.sleep(20);
  expect(t.app.mode.k).toBe("read");
  return t;
}

describe("Resume from a session's transcript", () => {
  test("a pane's own transcript and a sub-agent's have no Resume, a listed session's does", () => {
    expect(canResume(undefined)).toBe(true);
    expect(canResume({ k: "confirm" })).toBe(true);
    expect(canResume({ k: "pane" })).toBe(false);
    expect(canResume({ k: "read" })).toBe(false);
  });

  test("the prompt names an agent already running in that folder, a rex pane included", () => {
    expect(resumeAsk("fix", row, [])).toBe('Resume "fix" in omp? (y/n)');
    expect(resumeAsk("fix", row, [pane("rx:abc123")])).toBe('omp already runs in rx:abc123. Resume "fix" in another pane? (y/n)');
    expect(resumeAsk("fix", row, [pane("%1", { agent: "claude" }), pane("%2", { cwd: "/w/other" })])).toBe('Resume "fix" in omp? (y/n)');
    expect(resumeAsk("fix", undefined, [])).toBe('Resume "fix"? (y/n)');
  });

  test("R asks, n posts nothing and returns to the transcript", async () => {
    const { app, posts, press, screen } = await readSession();
    expect(screen()).toContain("R resume");
    await press("R");
    expect(screen()).toContain('Resume "fix the poll" in omp? (y/n)');
    await press("n");
    expect(posts).toEqual([]);
    expect(app.mode.k).toBe("read");
  });

  test("y starts the session and opens the new rex pane, not the Panes list", async () => {
    const { app, posts, press } = await readSession();
    await press("R", "y");
    await Bun.sleep(30);
    expect(posts).toEqual([{ path: "/api/sessions/s1/resume", body: {} }]);
    expect(app.mode).toMatchObject({ k: "pane", id: "rx:abc123" });
  });

  test("a session already open in a pane opens that pane and posts nothing", async () => {
    const { app, posts, press, screen } = await readSession([{ id: "s1", paneId: "rx:abc123", agent: "omp", label: "em-pi" }]);
    expect(screen()).not.toContain("R resume");
    await press("R");
    await Bun.sleep(20);
    expect(posts).toEqual([]);
    expect(app.mode).toMatchObject({ k: "pane", id: "rx:abc123" });
  });
});
