import { describe, expect, test } from "bun:test";
import { Api } from "../tui/api.ts";
import { App } from "../tui/app.ts";
import { whenOf, type JumpSpan } from "../tui/jump-time.ts";
import { renderApp } from "../tui/render.ts";

const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();
const span: JumpSpan = { first: at(2026, 12, 20, 8), last: at(2026, 12, 25, 18, 30) };

describe("the time typed to jump in a transcript", () => {
  test("relative times count back from the last message, not from now", () => {
    expect(whenOf("1h", span)).toBe(span.last - 3_600_000);
    expect(whenOf("2d ago", span)).toBe(span.last - 2 * 86_400_000);
    expect(whenOf("1w", { first: 0, last: 1000 })).toBe(0);
  });

  test("start, end and nothing typed", () => {
    expect(whenOf("", span)).toBe(0);
    expect(whenOf("start", span)).toBe(0);
    expect(whenOf("end", span)).toBe(span.last);
  });

  test("a clock time is on the last message's day, a date takes its year from it", () => {
    expect(whenOf("9:05", span)).toBe(at(2026, 12, 25, 9, 5));
    expect(whenOf("12-21 14:00", span)).toBe(at(2026, 12, 21, 14));
    expect(whenOf("2025-01-02", span)).toBe(at(2025, 1, 2));
  });

  test("what is not a real time is refused rather than rolled over", () => {
    for (const bad of ["25:00", "12:60", "02-30", "13-01", "soon", "1x", "12-25 9"]) expect(whenOf(bad, span)).toBeNull();
  });
});

describe("t in a transcript", () => {
  const calls: string[] = [];
  const make = (spanReply: unknown) => {
    const api = new Api("http://x", null);
    api.get = (async (path: string) => {
      calls.push(path);
      if (path.endsWith("?span=1")) {
        if (spanReply instanceof Error) throw spanReply;
        return spanReply;
      }
      if (path.includes("?time=")) return { ok: true, id: "m7", at: 70, ts: "" };
      if (path.includes("after=70")) return { entries: [{ id: "m7", at: 70, ts: "", kind: "user", text: "the message at the time" }], cursor: 70 };
      if (path.startsWith("/api/sessions/s1")) return { entries: [{ id: "m9", at: 90, ts: "", kind: "user", text: "the last message" }], cursor: 80 };
      return path === "/api/panes" ? [] : { ok: true, gates: [], runs: [], sessions: [{ id: "s1", project: "em-pi", title: "A session", at: 1 }] };
    }) as typeof api.get;
    const app = new App(api, () => ({ w: 100, h: 20 }), () => {});
    app.mode = { k: "read", id: "s1", title: "A session", entries: [{ id: "m9", at: 90, ts: "", kind: "user", text: "the last message" }], cursor: 80, from: 0 };
    return app;
  };
  const press = async (app: App, ...keys: string[]) => {
    for (const k of keys) {
      app.key(k);
      await Bun.sleep(5);
    }
  };
  const screen = (app: App) => renderApp(app).join("\n").replace(/\x1b\[[0-9;]*m/g, "");

  test("Enter opens the transcript from the first message at or after the typed time", async () => {
    calls.length = 0;
    const app = make({ ok: true, first: "2026-12-20T08:00:00Z", last: "2026-12-25T10:30:00Z" });
    await press(app, "t");
    expect(screen(app)).toContain("Jump to");
    await press(app, "1", "h", "enter");
    const time = calls.find((c) => c.includes("?time="))!;
    expect(Number(time.split("=")[1])).toBe(Date.parse("2026-12-25T10:30:00Z") - 3_600_000);
    expect(calls).toContain("/api/sessions/s1?after=70&limit=40");
    expect(screen(app)).toContain("the message at the time");
    expect(screen(app)).not.toContain("Jump to");
  });

  test("a time that is not understood sends nothing and keeps the prompt for correcting", async () => {
    calls.length = 0;
    const app = make({ ok: true, first: "2026-12-20T08:00:00Z", last: "2026-12-25T10:30:00Z" });
    await press(app, "t", "s", "o", "o", "n", "enter");
    expect(calls.some((c) => c.includes("?time="))).toBe(false);
    expect(screen(app)).toContain("Not a time");
    expect(screen(app)).toContain("soon");
  });

  test("Esc drops the prompt and keeps the transcript where it was", async () => {
    const app = make({ ok: true, first: "2026-12-20T08:00:00Z", last: "2026-12-25T10:30:00Z" });
    await press(app, "t", "x", "esc");
    expect(screen(app)).toContain("the last message");
    expect(screen(app)).not.toContain("Jump to");
  });

  test("a session without timestamps shows the server's words and opens no prompt", async () => {
    const app = make(new Error("This session has no timestamps."));
    await press(app, "t");
    expect(screen(app)).toContain("no timestamps");
    expect(screen(app)).not.toContain("Jump to");
  });
});
