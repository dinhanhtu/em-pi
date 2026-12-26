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
    const r = await askSteward(api, "rx:a1b2c3", "", () => false, nap);
    expect(posts).toEqual(["/api/panes/rx%3Aa1b2c3/steward"]);
    expect(r?.state).toBe("done");
    const rows = stewardLines(r!, 60).join("\n");
    expect(rows).toContain("fixing the build");
    expect(rows).toContain("api: rebase");
    expect(rows).toContain("web");
  });

  test("failure and giving up say so, and leaving drops the answer", async () => {
    expect((await askSteward(fakeApi([{ state: "failed" }]).api, "rx:a1b2c3", "", () => false, nap))?.error).toBe("The steward could not answer.");
    expect((await askSteward(fakeApi([{ state: "working" }]).api, "rx:a1b2c3", "", () => false, nap, 1000, 3000))?.error).toBe("The steward took too long.");
    expect(await askSteward(fakeApi([{ state: "done", text: "x" }]).api, "rx:a1b2c3", "", () => true, nap)).toBeNull();
    expect(stewardLines(stewardWorking(), 40)[0]).toContain("reading");
  });

  test("a digit sends the proposed message to its pane once; a refusal keeps its reason", async () => {
    const { api, posts } = fakeApi([{ state: "done", text: "Two things.", sends: [{ paneId: "%1", name: "api", text: "rebase" }, { paneId: "%2", name: "web", text: "retry" }] }]);
    const replies: string[] = [];
    api.post = (async (path: string, body?: unknown) => {
      if (!path.endsWith("/reply")) return (posts.push(path), { id: "j1" });
      replies.push(`${path} ${JSON.stringify(body)}`);
      if (path.includes("%252")) throw new Error("web is waiting on you");
      return { ok: true };
    }) as typeof api.post;
    const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
    await app.poll();
    app.key("enter");
    await Bun.sleep(10);
    app.key("w");
    await Bun.sleep(1200);
    app.key("1");
    await Bun.sleep(20);
    app.key("1");
    app.key("2");
    await Bun.sleep(20);
    expect(replies).toEqual(['/api/panes/%251/reply {"text":"rebase"}', '/api/panes/%252/reply {"text":"retry"}']);
    const screen = renderApp(app).map(plain).join("\n");
    expect(screen).toContain("Sent to api.");
    expect(screen).toContain("web is waiting on you");
  });

  test("a digit past the messages opens omp in that project once and goes to its pane; a refusal keeps its reason", async () => {
    const { api } = fakeApi([{ state: "done", text: "Two projects.", sends: [{ paneId: "%1", name: "api", text: "rebase" }], opens: ["web", "docs"] }]);
    const opened: string[] = [];
    api.post = (async (path: string, body?: unknown) => {
      if (path !== "/api/projects/open") return { id: "j1" };
      opened.push(JSON.stringify(body));
      if ((body as { name: string }).name === "docs") throw new Error("docs is not a project folder");
      return { paneId: "%9" };
    }) as typeof api.post;
    const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
    await app.poll();
    app.key("enter");
    await Bun.sleep(10);
    app.key("w");
    await Bun.sleep(1200);
    const screen = () => renderApp(app).map(plain).join("\n");
    expect(screen()).toContain("2. web");
    expect(screen()).toContain("3. docs");
    app.key("4");
    app.key("3");
    await Bun.sleep(20);
    expect(screen()).toContain("docs is not a project folder");
    app.key("2");
    app.key("2");
    await Bun.sleep(20);
    expect(opened).toEqual(['{"name":"docs","agent":"omp"}', '{"name":"web","agent":"omp"}']);
    expect(screen()).toContain("▎ web");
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

  test("a asks the steward a question: its words go as `ask`, the answer shows under them, and an empty box or Esc asks nothing", async () => {
    const { api } = fakeApi([{ state: "done", text: "Report." }, { state: "done", text: "It is on the third test." }]);
    const bodies: unknown[] = [];
    api.post = (async (_path: string, body?: unknown) => (bodies.push(body), { id: "j1" })) as typeof api.post;
    const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
    await app.poll();
    app.key("enter");
    await Bun.sleep(10);
    app.key("w");
    await Bun.sleep(1200);
    const screen = () => renderApp(app).map(plain).join("\n");
    app.key("a");
    expect(screen()).toContain("Ask the steward:");
    app.key("enter");
    app.key("a");
    app.key("esc");
    expect(bodies).toEqual([{}]);
    app.key("a");
    for (const c of "where is it?") app.key(c);
    app.key("enter");
    await Bun.sleep(1200);
    expect(bodies).toEqual([{}, { ask: "where is it?" }]);
    expect(screen()).toContain("You asked: where is it?");
    expect(screen()).toContain("third test");
  });

  test("t on the Panes list asks about all the panes at once, a asks it a question, and Esc returns to the list", async () => {
    const { api } = fakeApi([{ state: "done", text: "Two panes need you.", sends: [{ paneId: "%1", name: "api", text: "rebase" }] }, { state: "done", text: "Start with api." }]);
    const posts: { path: string; body: unknown }[] = [];
    api.post = (async (path: string, body?: unknown) => (posts.push({ path, body }), { id: "j1" })) as typeof api.post;
    const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
    await app.poll();
    const screen = () => renderApp(app).map(plain).join("\n");
    expect(screen()).toContain("t steward");
    app.key("t");
    expect(screen()).toContain("reading the panes");
    await Bun.sleep(1200);
    expect(posts).toEqual([{ path: "/api/steward", body: {} }]);
    expect(screen()).toContain("▎ All panes");
    expect(screen()).toContain("Two panes need you.");
    expect(screen()).toContain("1. api: rebase");
    app.key("a");
    for (const c of "which first?") app.key(c);
    app.key("enter");
    await Bun.sleep(1200);
    expect(posts[1]).toEqual({ path: "/api/steward", body: { ask: "which first?" } });
    expect(screen()).toContain("Start with api.");
    app.key("esc");
    await Bun.sleep(20);
    expect(screen()).not.toContain("Start with api.");
    expect(screen()).toContain("t steward");
  });
});
