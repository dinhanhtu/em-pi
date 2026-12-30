import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { askSteward } from "../tui/steward.ts";
import { stewardBrief } from "../tui/steward-brief.ts";

function fakeApi(saved: unknown) {
  const posts: { path: string; body: unknown }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => {
    if (path === "/api/steward-notify") {
      if (saved === null) throw new Error("down");
      return saved;
    }
    return { state: "done", text: "ok" };
  }) as typeof api.get;
  api.post = (async (path: string, body: unknown) => (posts.push({ path, body }), { id: "j1" })) as typeof api.post;
  return { api, posts };
}

describe("The steward request in the text client carries the phone's model and focus", () => {
  test("the saved model and focus go with the question", async () => {
    const { api } = fakeApi({ ok: true, on: false, model: " alibaba-token-plan/qwen3.6-flash ", focus: "failing tests" });
    expect(await stewardBrief(api, "what is blocked?")).toEqual({ ask: "what is blocked?", focus: "failing tests", model: "alibaba-token-plan/qwen3.6-flash" });
  });

  test("nothing saved, or a host that cannot say, gives the plain request", async () => {
    expect(await stewardBrief(fakeApi({ ok: true, on: false, model: "", focus: "  " }).api, "")).toEqual({});
    expect(await stewardBrief(fakeApi(null).api, "why?")).toEqual({ ask: "why?" });
  });

  test("a report on a rex pane posts them to that pane's steward route", async () => {
    const { api, posts } = fakeApi({ ok: true, on: true, model: "m/x", focus: "decisions" });
    await askSteward(api, "rx:a1b2c3", "", () => false, async () => {});
    expect(posts).toEqual([{ path: "/api/panes/rx%3Aa1b2c3/steward", body: { focus: "decisions", model: "m/x" } }]);
  });

  test("the desk-wide report carries them too", async () => {
    const { api, posts } = fakeApi({ ok: true, on: true, model: "", focus: "decisions" });
    await askSteward(api, null, "anything blocked?", () => false, async () => {});
    expect(posts).toEqual([{ path: "/api/steward", body: { ask: "anything blocked?", focus: "decisions" } }]);
  });
});
