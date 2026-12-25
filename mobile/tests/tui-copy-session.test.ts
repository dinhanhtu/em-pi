import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { renderApp } from "../tui/render.ts";
import { exportSession } from "../tui/copy-session.ts";

const api = (reply: unknown) => {
  const a = new Api("http://x", "t");
  a.get = (async () => {
    if (reply instanceof Error) throw reply;
    return reply;
  }) as typeof a.get;
  return a;
};

describe("copying a session as Markdown", () => {
  test("it returns the server's text and counts the messages", async () => {
    expect(await exportSession(api({ ok: true, text: "# T", messages: 1, complete: true }), "s")).toEqual({ text: "# T", note: "Copied 1 message." });
  });

  test("a truncated export says the phone's Download has more", async () => {
    const r = await exportSession(api({ ok: true, text: "x", messages: 5, complete: false }), "s");
    expect("note" in r && r.note).toContain("Download has more");
  });

  test("a server error comes back as the reason", async () => {
    expect(await exportSession(api(new Error("no such session")), "s")).toEqual({ error: "no such session" });
  });

  test("y in a transcript reports the copy, and a failure as an error", async () => {
    const screen = (app: App) => renderApp(app).join("\n").replace(/\x1b\[[0-9;]*m/g, "");
    const make = (reply: unknown) => {
      const app = new App(api(reply), () => ({ w: 90, h: 24 }), () => {});
      app.mode = { k: "read", id: "rx-1", title: "T", entries: [], cursor: null, from: 0 };
      return app;
    };
    const ok = make({ ok: true, text: "x", messages: 2, complete: true });
    ok.key("y");
    await Bun.sleep(20);
    expect(screen(ok)).toContain("Copied 2 messages.");
    const bad = make(new Error("no such session"));
    bad.key("y");
    await Bun.sleep(20);
    expect(screen(bad)).toContain("no such session");
  });
});
