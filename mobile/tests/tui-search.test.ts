import { describe, expect, test } from "bun:test";
import type { Found } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { searchKey, startSearch } from "../tui/content-search.ts";
import { renderApp } from "../tui/render.ts";
import { stripAnsi } from "../tui/visual.ts";

const found: Found = {
  results: [
    {
      id: "s1",
      agent: "omp",
      project: "em-pi",
      title: "Fix the cache",
      updated: Date.now() - 3600_000,
      hits: [
        { id: "h1", at: 12, ts: "", kind: "user", snippet: "why is the Cache stale" },
        { id: "h2", at: 20, ts: "", kind: "assistant", snippet: "the cache key lacked the\nproject" },
      ],
    },
    { id: "s2", agent: "claude", project: "other", title: "", updated: Date.now() - 86_400_000, hits: [{ id: "h3", at: 5, ts: "", kind: "user", snippet: "cache it" }] },
  ],
  searched: 8,
  total: 30,
  partial: true,
};

describe("searching inside sessions from the Sessions tab", () => {
  const calls: string[] = [];
  let reply: Found = found;
  const make = () => {
    const api = new Api("http://x", null);
    api.get = (async (path: string) => {
      calls.push(path);
      if (path.startsWith("/api/search")) return reply;
      if (path.startsWith("/api/sessions/")) return { entries: [{ id: "e1", at: 12, ts: "", kind: "user", text: "why is the Cache stale" }], cursor: 12 };
      return path === "/api/panes" ? [] : { ok: true, gates: [], runs: [], sessions: [] };
    }) as typeof api.get;
    api.post = (async () => ({ ok: true })) as typeof api.post;
    const app = new App(api, () => ({ w: 100, h: 20 }), () => {});
    app.tab = "sessions";
    return app;
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };
  const screen = (app: App) => stripAnsi(renderApp(app).join("\n")); // the words searched for are coloured, which splits a row

  test("a query under two letters is not sent, and Tab changes the agent without searching an empty box", () => {
    const s = startSearch();
    searchKey(s, "a");
    expect(searchKey(s, "enter")).toBe("short");
    expect(searchKey(s, "tab")).toBeNull();
    expect(s.scope).toBe("omp");
  });

  test("f, the words, Enter: the server is asked with those words and the coverage and hits show", async () => {
    calls.length = 0;
    reply = found;
    const app = make();
    await press(app, "f", ..."cache", "enter");
    expect(calls).toContain("/api/search?q=cache");
    const text = screen(app);
    expect(text).toContain("2 sessions with those words · looked through 8 of the latest 30");
    expect(text).toContain("why is the Cache stale");
    expect(text).toContain("the cache key lacked the project");
    expect(text).toContain("Fix the cache");
    expect(renderApp(app).join("\n")).toMatch(/38;2;241;250;140mCache/); // the words found are marked in the snippet, in any case
  });

  test("Tab searches again for one agent, as the phone's agent chips do", async () => {
    calls.length = 0;
    const app = make();
    await press(app, "f", ..."cache", "enter", "tab");
    expect(calls.at(-1)).toBe("/api/search?q=cache&agent=omp");
  });

  test("a second Enter opens the chosen hit from its message, and Esc returns to the same results", async () => {
    calls.length = 0;
    const app = make();
    await press(app, "f", ..."cache", "enter", "down", "enter");
    expect(calls.at(-1)).toBe("/api/sessions/s1?after=20&limit=40");
    expect(app.mode.k).toBe("read");
    expect(screen(app)).not.toContain("i type");
    await press(app, "esc");
    expect(app.mode.k).toBe("search");
    expect(screen(app)).toContain("the cache key lacked the project");
  });

  test("no result says so, and Esc empties the words before it leaves", async () => {
    reply = { results: [], searched: 30, total: 30, partial: false };
    const app = make();
    await press(app, "f", ..."zzz", "enter");
    expect(screen(app)).toContain("No session has those words · looked through the latest 30");
    await press(app, "esc");
    expect(app.mode.k).toBe("search");
    await press(app, "esc");
    expect(app.mode.k).toBe("list");
  });
});
