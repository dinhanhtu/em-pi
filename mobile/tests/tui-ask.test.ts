import { describe, expect, test } from "bun:test";
import type { AskInfo, Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { askKey, readAsk, sendAsk } from "../tui/ask.ts";
import { renderApp } from "../tui/render.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const opt = (label: string, checked = false) => ({ label, checked, disabled: false });
const form: AskInfo = {
  id: "a1",
  supported: true,
  fields: [
    { question: "Which database?", multi: false, other: true, options: [opt("Postgres"), opt("SQLite")] },
    { question: "Which extras?", multi: true, options: [opt("Cache"), opt("Queue", true)] },
  ],
};
const pane = { paneId: "rx:a1b2c3", agent: "omp", name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false } as unknown as Pane;

function setup(open: { ask: AskInfo | null }) {
  const posts: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [pane] : path.endsWith("/ask") ? open : path.includes("/screen") ? { lines: "screen" } : path.endsWith("/approval") ? { approval: null } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body: unknown) => (posts.push({ path, body }), { ok: true })) as typeof api.post;
  const app = new App(api, () => ({ w: 80, h: 20 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(5));
  };
  return { app, api, posts, press };
}

describe("Answering an agent's question form", () => {
  test("a single choice replaces the pick, a multi choice toggles, and a form with a blank answer does not send", async () => {
    const { api } = setup({ ask: form });
    const a = await readAsk(api, "rx:a1b2c3", "omp");
    expect(a.picks).toEqual([[], [1]]);
    expect(askKey(a, "enter")).toBe("handled");
    expect(a.q).toBe(0);
    askKey(a, "1");
    askKey(a, "2");
    expect(a.picks[0]).toEqual([1]);
    askKey(a, "enter");
    askKey(a, "1");
    askKey(a, "2");
    expect(a.picks[1]).toEqual([0]);
    expect(askKey(a, "enter")).toBe("send");
    expect(askKey(a, "y")).toBeNull();
  });

  test("a typed Other answer stands in for the pick and goes with the answers under the form's id", async () => {
    const { api, posts } = setup({ ask: form });
    const a = await readAsk(api, "rx:a1b2c3", "omp");
    askKey(a, "o");
    for (const k of "Mongo") askKey(a, k);
    askKey(a, "enter");
    askKey(a, "enter");
    expect(askKey(a, "enter")).toBe("send");
    const done = await sendAsk(api, "rx:a1b2c3", a, 1000);
    expect(posts[0]).toEqual({ path: "/api/panes/rx%3Aa1b2c3/ask", body: { id: "a1", answers: [[], [1]], others: ["Mongo", null] } });
    expect((await readAsk(api, "rx:a1b2c3", "omp", done, 2000)).info).toBeNull();
    expect((await readAsk(api, "rx:a1b2c3", "omp", done, 6000)).info?.id).toBe("a1");
  });

  test("Enter on a question with no answer says what to do instead of staying silent, and stays quiet once it is answered", async () => {
    const { app, posts, press } = setup({ ask: form });
    await app.poll();
    await press("enter");
    await Bun.sleep(20);
    await press("enter");
    expect(app.toast).toEqual({ text: "Choose an answer first: press its number, or o to type one.", bad: true });
    await press("1", "enter");
    expect(app.toast?.text ?? "").not.toContain("Choose an answer");
    expect(posts).toEqual([]);
  });

  test("a pane without an omp agent never asks the server, and a failed read keeps the form open", async () => {
    const { api } = setup({ ask: form });
    expect((await readAsk(api, "rx:a1b2c3", null)).info).toBeNull();
    const a = await readAsk(api, "rx:a1b2c3", "omp");
    api.get = (async () => Promise.reject(new Error("down"))) as typeof api.get;
    expect(await readAsk(api, "rx:a1b2c3", "omp", a)).toBe(a);
  });

  test("an open rex pane shows the question and the keys fill it in and send it", async () => {
    const { app, posts, press } = setup({ ask: form });
    await app.poll();
    await press("enter");
    await Bun.sleep(20);
    const text = renderApp(app).map(plain).join("\n");
    expect(text).toContain("Which database? (1/2)");
    expect(text).toContain("1 ( ) Postgres");
    await press("1", "enter", "1", "enter");
    expect(posts[0]).toEqual({ path: "/api/panes/rx%3Aa1b2c3/ask", body: { id: "a1", answers: [[0], [0, 1]], others: [null, null] } });
  });
});
