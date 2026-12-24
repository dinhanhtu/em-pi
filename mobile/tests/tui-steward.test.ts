import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { askSteward, stewardLines, stewardWorking } from "../tui/steward.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (paneId: string): Pane => ({ paneId, agent: "omp", name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;
const nap = async () => {};

function fakeApi(jobs: object[]) {
  const posts: string[] = [];
  const api = new Api("http://x", "t");
  let n = 0;
  api.get = (async (path: string) => (path === "/api/panes" ? [pane("rx:a1b2c3")] : path.startsWith("/api/steward/") ? jobs[Math.min(n++, jobs.length - 1)] : path.includes("/screen") ? { lines: "" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string) => (posts.push(path), { id: "j1" })) as typeof api.post;
  return { api, posts };
}

describe("Steward report in the text client", () => {
  test("a rex pane is asked, then polled until done", async () => {
    const { api, posts } = fakeApi([{ state: "working" }, { state: "done", text: "It is fixing the build.", sends: [{ paneId: "%1", name: "api", text: "rebase" }], opens: ["web"] }]);
    const r = await askSteward(api, "rx:a1b2c3", () => false, nap);
    expect(posts).toEqual(["/api/panes/rx%3Aa1b2c3/steward"]);
    expect(r?.state).toBe("done");
    const rows = stewardLines(r!, 60).join("\n");
    expect(rows).toContain("fixing the build");
    expect(rows).toContain("api: rebase");
    expect(rows).toContain("web");
  });

  test("failure and giving up say so, and leaving drops the answer", async () => {
    expect((await askSteward(fakeApi([{ state: "failed" }]).api, "rx:a1b2c3", () => false, nap))?.error).toBe("The steward could not answer.");
    expect((await askSteward(fakeApi([{ state: "working" }]).api, "rx:a1b2c3", () => false, nap, 1000, 3000))?.error).toBe("The steward took too long.");
    expect(await askSteward(fakeApi([{ state: "done", text: "x" }]).api, "rx:a1b2c3", () => true, nap)).toBeNull();
    expect(stewardLines(stewardWorking(), 40)[0]).toContain("reading");
  });

  test("w opens the report on the screen and Esc returns to the pane", async () => {
    const { api } = fakeApi([{ state: "done", text: "Waiting on your review." }]);
    const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
    await app.poll();
    app.key("enter");
    await Bun.sleep(10);
    app.key("w");
    await Bun.sleep(1200);
    expect(renderApp(app).map(plain).join("\n")).toContain("Waiting on your review.");
    app.key("esc");
    await Bun.sleep(20);
    expect(renderApp(app).map(plain).join("\n")).not.toContain("Waiting on your review.");
  });
});
