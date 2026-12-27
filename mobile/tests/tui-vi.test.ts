import { describe, expect, test } from "bun:test";
import type { Pane } from "../web/src/types.ts";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { replyOf, translateReply } from "../tui/vi.ts";

const plain = (s: string) => s.replace(/\x1b\[[0-9;]*m/g, "");
const pane = (extra: Partial<Pane> = {}): Pane => ({ paneId: "rx:a1b2c3", agent: "omp", name: null, cwd: "/w/em-pi", status: "idle", pinnedAt: null, watching: false, ...extra }) as Pane;

function setup(p: Pane, translate: (body: { text: string; project: string }) => unknown) {
  const posts: { path: string; body: { text: string; project: string } }[] = [];
  const api = new Api("http://x", "t");
  api.get = (async (path: string) => (path === "/api/panes" ? [p] : path.includes("/screen") ? { lines: "" } : { gates: [], runs: [] })) as typeof api.get;
  api.post = (async (path: string, body: { text: string; project: string }) => {
    posts.push({ path, body });
    const r = translate(body);
    if (r instanceof Error) throw r;
    return r;
  }) as typeof api.post;
  const app = new App(api, () => ({ w: 60, h: 14 }), () => {});
  const press = async (...keys: string[]) => {
    for (const k of keys) (app.key(k), await Bun.sleep(10));
  };
  return { api, app, press, posts };
}

describe("a pane's last reply in Vietnamese", () => {
  test("the card's markdown reply is what is translated, with the plain one as the fallback", () => {
    expect(replyOf(pane({ lastReplyMd: " **done** ", lastReply: "done" }))).toBe("**done**");
    expect(replyOf(pane({ lastReply: "done" }))).toBe("done");
    expect(replyOf(pane())).toBe("");
  });

  test("a pane with no reply is not sent to the translator", async () => {
    const { api, posts } = setup(pane(), () => ({ ok: true, vi: "x" }));
    expect(await translateReply(api, pane())).toEqual({ error: "This pane has no reply to translate yet." });
    expect(posts).toEqual([]);
  });

  test("a helper that is down is reported, not shown as the English words", async () => {
    const p = pane({ lastReply: "Fixed it." });
    expect(await translateReply(setup(p, () => new Error("The translator is down.")).api, p)).toEqual({ error: "The translator is down." });
    expect(await translateReply(setup(p, () => ({ ok: true, vi: "  " })).api, p)).toEqual({ error: "The translator gave nothing back." });
  });

  test("d in an open pane posts the reply with its project, shows the Vietnamese, and Esc returns to the pane", async () => {
    const { app, press, posts } = setup(pane({ lastReply: "Fixed it." }), () => ({ ok: true, vi: "Đã sửa xong." }));
    await app.poll();
    await press("enter", "d");
    await Bun.sleep(20);
    expect(posts).toEqual([{ path: "/api/translate", body: { text: "Fixed it.", project: "em-pi" } }]);
    expect(app.mode.k).toBe("vi");
    expect(renderApp(app).map(plain).join("\n")).toContain("Đã sửa xong.");
    await press("esc");
    expect(app.mode.k).toBe("pane");
  });

  test("d in a pane with no reply stays in the pane and says why", async () => {
    const { app, press } = setup(pane(), () => ({ ok: true, vi: "x" }));
    await app.poll();
    await press("enter", "d");
    await Bun.sleep(20);
    expect(app.mode.k).toBe("pane");
    expect(renderApp(app).map(plain).join("\n")).toContain("no reply to translate");
  });
});
