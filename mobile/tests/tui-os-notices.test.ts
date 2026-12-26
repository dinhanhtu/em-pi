import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { noticesKey, startNotices, type Notice } from "../tui/os-notices.ts";
import { renderApp } from "../tui/render.ts";

const notice = (id: string, over: Partial<Notice> = {}): Notice => ({ id, at: Date.now() - 180_000, app: "Slack", title: `Title ${id}`, body: `Body ${id}`, readAt: null, ...over });

describe("The PC's notifications in the text client", () => {
  const make = (initial: Notice[]) => {
    let list = initial;
    const calls: string[] = [];
    const api = new Api("http://x", null);
    api.get = (async (path: string) => (path === "/api/os-notices" ? { ok: true, notices: list, unread: list.filter((n) => n.readAt === null).length } : { ok: true, gates: [], runs: [], sessions: [] })) as typeof api.get;
    api.post = (async (path: string, body?: { ids: string[]; read: boolean }) => {
      calls.push(`${path} ${JSON.stringify(body ?? null)}`);
      if (path.endsWith("/read")) list = list.map((n) => (body!.ids.includes(n.id) ? { ...n, readAt: body!.read ? Date.now() : null } : n));
      if (path.endsWith("/clear")) list = list.filter((n) => n.readAt === null);
      return { ok: true };
    }) as typeof api.post;
    return { app: new App(api, () => ({ w: 100, h: 20 }), () => {}), calls };
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };
  const screen = (app: App) => renderApp(app).join("\n").replace(/\x1b\[[0-9;]*m/g, "");

  test("N lists the unread notices and hides the read ones until H", async () => {
    const { app } = make([notice("a"), notice("b", { readAt: Date.now() })]);
    await press(app, "N");
    let text = screen(app);
    expect(text).toContain("Title a");
    expect(text).toContain("3m ago");
    expect(text).not.toContain("Title b");
    await press(app, "H");
    text = screen(app);
    expect(text).toContain("Title b");
  });

  test("Enter marks the chosen notice read and the list drops it", async () => {
    const { app, calls } = make([notice("a"), notice("b")]);
    await press(app, "N", "j", "enter");
    expect(calls).toEqual(['/api/os-notices/read {"ids":["b"],"read":true}']);
    const text = screen(app);
    expect(text).toContain("Title a");
    expect(text).not.toContain("Title b");
  });

  test("x drops the read ones only after a yes, and is not offered with none read", async () => {
    expect(noticesKey(startNotices([notice("a")]), "x")).toBeNull();
    const { app, calls } = make([notice("a"), notice("b", { readAt: Date.now() })]);
    await press(app, "N", "x");
    expect(screen(app)).toContain("Drop the notices already marked read?");
    await press(app, "n");
    expect(calls).toEqual([]);
    await press(app, "x", "y");
    expect(calls).toEqual(["/api/os-notices/clear null"]);
    expect(app.mode.k).toBe("pcNotices");
    expect(screen(app)).toContain("Dropped the read notices.");
  });

  test("M marks every unread notice read in one request", async () => {
    const { app, calls } = make([notice("a"), notice("b")]);
    await press(app, "N", "M");
    expect(calls).toEqual(['/api/os-notices/read {"ids":["a","b"],"read":true}']);
    expect(screen(app)).toContain("Nothing unread.");
  });

  test("the Inbox tab counts the unread notices and says so, and the count follows what is read", async () => {
    const { app } = make([notice("a"), notice("b"), notice("c", { readAt: Date.now() })]);
    await app.poll();
    app.key("tab");
    await Bun.sleep(5);
    expect(app.tab).toBe("inbox");
    expect(screen(app)).toContain("2 unread from your PC");
    expect(screen(app)).toContain("Inbox (2)");
    await press(app, "N", "M", "q");
    expect(app.noticeUnread).toBe(0);
    expect(screen(app)).not.toContain("unread from your PC");
  });

  test("a failed read of the notices keeps the last count", async () => {
    const { app } = make([notice("a")]);
    await app.poll();
    expect(app.noticeUnread).toBe(1);
    const get = app.api.get.bind(app.api);
    app.api.get = ((path: string) => (path === "/api/os-notices" ? Promise.reject(new Error("down")) : get(path))) as typeof app.api.get;
    await app.poll();
    expect(app.noticeUnread).toBe(1);
  });
});
