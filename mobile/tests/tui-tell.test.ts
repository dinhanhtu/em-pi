import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import type { TellResult } from "../web/src/tellLogic.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (paneId: string, agent: Pane["agent"]): Pane => ({ paneId, agent, name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false }) as unknown as Pane;

/** `answers` are what POST /api/tell says to each call in turn; `posts` records every other write with its body. */
function setup(panes: Pane[], answers: TellResult[]) {
  const posts: [string, unknown][] = [];
  const tells: unknown[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? panes : path.includes("/screen") ? { lines: "" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body: unknown) => {
    if (path === "/api/tell") return tells.push(body), answers.shift() ?? { kind: "none" };
    return posts.push([path, body]), { ok: true };
  }) as typeof api.post;
  const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  const type = (text: string) => press("i", ...text, "enter");
  return { app, posts, tells, press, type };
}

const target = "rx:ffffff";

describe("tell another pane from an open pane's message box", () => {
  test("an ordinary message is sent to the pane and costs no /api/tell request", async () => {
    const { app, posts, tells, type } = setup([pane("rx:a1b2c3", "omp")], []);
    await app.poll();
    app.key("enter");
    await Bun.sleep(5);
    await type("run the tests");
    expect(tells).toEqual([]);
    expect(posts).toEqual([["/api/panes/rx%3Aa1b2c3/send", { text: "run the tests" }]]);
  });

  test("a command the server already sent on says so and leaves this pane alone", async () => {
    const { app, posts, tells, type } = setup([pane("rx:a1b2c3", "omp")], [{ kind: "match", paneId: target, name: "raspberry", text: "run the tests", sent: true }]);
    await app.poll();
    app.key("enter");
    await Bun.sleep(5);
    await type("tell raspberry run the tests");
    expect(tells).toEqual([{ text: "tell raspberry run the tests", from: "rx:a1b2c3" }]);
    expect(posts).toEqual([]);
    expect(app.toast).toEqual({ text: "Sent to raspberry: run the tests", bad: false });
  });

  test("a proposed command waits for y, which types it into the other rex pane; n keeps the draft", async () => {
    const answer: TellResult = { kind: "match", paneId: target, name: "raspberry", text: "run the tests", sent: false };
    const { app, posts, press, type } = setup([pane("rx:a1b2c3", "omp")], [answer, answer]);
    await app.poll();
    app.key("enter");
    await Bun.sleep(5);
    await type("tell raspberry run the tests");
    expect(renderApp(app).map(plain).join("\n")).toContain('Send "run the tests" to raspberry instead of this pane?');
    await press("n");
    expect(posts).toEqual([]);
    expect(app.mode.k === "pane" && app.mode.typing).toBe("tell raspberry run the tests");
    await press("enter");
    await press("y");
    expect(posts).toEqual([[`/api/panes/${encodeURIComponent(target)}/reply`, { text: "run the tests" }]]);
    expect(app.mode.k === "pane" && app.mode.typing).toBeNull();
    expect(app.toast).toEqual({ text: "Sent to raspberry: run the tests", bad: false });
  });

  test("a project with no agent is only started after y, by asking the server again with send", async () => {
    const { app, posts, tells, press, type } = setup(
      [pane("rx:a1b2c3", "omp")],
      [
        { kind: "start", project: "koufu-v1", text: "run the tests", sent: false },
        { kind: "start", project: "koufu-v1", text: "run the tests", sent: true, paneId: target },
      ],
    );
    await app.poll();
    app.key("enter");
    await Bun.sleep(5);
    await type("tell koufu-v1 run the tests");
    expect(renderApp(app).map(plain).join("\n")).toContain("koufu-v1 has no agent running.");
    expect(tells).toHaveLength(1);
    await press("y");
    expect(tells[1]).toEqual({ text: "tell koufu-v1 run the tests", from: "rx:a1b2c3", send: true });
    expect(posts).toEqual([]);
    expect(app.toast).toEqual({ text: "Started omp in koufu-v1 and sent: run the tests", bad: false });
  });

  test("a start the server refuses keeps the draft and shows its reason", async () => {
    const { app, press, type } = setup(
      [pane("rx:a1b2c3", "omp")],
      [
        { kind: "start", project: "koufu-v1", text: "x", sent: false },
        { kind: "start", project: "koufu-v1", text: "x", sent: false, reason: "omp did not start in time" },
      ],
    );
    await app.poll();
    app.key("enter");
    await Bun.sleep(5);
    await type("tell koufu-v1 x");
    await press("y");
    expect(app.toast).toEqual({ text: "omp did not start in time", bad: true });
    expect(app.mode.k === "pane" && app.mode.typing).toBe("tell koufu-v1 x");
  });

  test("words that open like a command but name no pane are sent here as usual", async () => {
    const { app, posts, tells, type } = setup([pane("rx:a1b2c3", "omp")], [{ kind: "none" }]);
    await app.poll();
    app.key("enter");
    await Bun.sleep(5);
    await type("have a look at the failing test");
    expect(tells).toHaveLength(1);
    expect(posts).toEqual([["/api/panes/rx%3Aa1b2c3/send", { text: "have a look at the failing test" }]]);
  });

  test("a shell pane has no agent to forward from: nothing is asked of the server", async () => {
    const { app, posts, tells, type } = setup([pane("rx:a1b2c3", null)], []);
    await app.poll();
    app.showAll = true;
    app.key("enter");
    await Bun.sleep(5);
    await type("tell raspberry ls");
    expect(tells).toEqual([]);
    expect(posts).toHaveLength(1);
  });
});
