import { describe, expect, test } from "bun:test";
import { offlineSince, savedTime, setOffline, subscribeOffline } from "../web/src/offline.ts";

const sw = require("../web/public/sw-cache.js") as {
  classify(path: string, search: string): "static" | "data" | null;
  refs(text: string): string[];
  toDrop(entries: { key: string; at: number }[], now: number, max?: number, maxAge?: number): string[];
  stale(cached: string[], wanted: string[]): string[];
};

describe("what the service worker keeps", () => {
  test("history is kept; live panes, searches, exports, images and writes' routes are not", () => {
    expect(sw.classify("/api/sessions", "?limit=60")).toBe("data");
    expect(sw.classify("/api/sessions/abc-123", "?limit=40&after=0")).toBe("data");
    expect(sw.classify("/api/pins", "?all=1")).toBe("data");
    expect(sw.classify("/api/em/tasks", "?status=todo&project=em")).toBe("data");
    expect(sw.classify("/api/em/tasks/detail", "?project=em&id=T1")).toBe("data");
    expect(sw.classify("/api/sessions/abc", "?q=password")).toBeNull();
    expect(sw.classify("/api/sessions/abc", "?export=md")).toBeNull();
    expect(sw.classify("/api/sessions/abc", "?time=1700000000000")).toBeNull();
    expect(sw.classify("/api/sessions/abc/images/u/0", "")).toBeNull();
    expect(sw.classify("/api/sessions/abc/media", "?path=x")).toBeNull();
    expect(sw.classify("/api/panes", "")).toBeNull();
    expect(sw.classify("/api/panes/%251/session", "")).toBeNull();
    expect(sw.classify("/api/devices", "")).toBeNull();
    expect(sw.classify("/api/em/tasks/status", "")).toBeNull();
    expect(sw.classify("/api/em/tasks/note", "")).toBeNull();
  });
  test("the app's own files are kept", () => {
    expect(sw.classify("/assets/index-BYDSfWYm.js", "")).toBe("static");
    expect(sw.classify("/fonts/mona-sans-latin.woff2", "")).toBe("static");
    expect(sw.classify("/manifest.json", "")).toBe("static");
  });
  test("bundle and font paths are read out of html and css", () => {
    expect(sw.refs('<script src="/assets/index-A1.js"></script><link href="/assets/index-B2.css">')).toEqual(["/assets/index-A1.js", "/assets/index-B2.css"]);
    expect(sw.refs('@font-face { src: url("/fonts/mona.woff2") }')).toEqual(["/fonts/mona.woff2"]);
    expect(sw.refs('<a href="/api/sessions">')).toEqual([]);
  });
  test("an old build's bundles go, fonts and other files stay", () => {
    expect(sw.stale(["/assets/old.js", "/assets/new.js", "/fonts/f.woff2", "/index.html"], ["/assets/new.js"])).toEqual(["/assets/old.js"]);
  });
  test("saved copies expire after two weeks and the oldest go past the cap", () => {
    const now = 100 * 86400000;
    const day = 86400000;
    const entries = [
      { key: "old", at: now - 15 * day },
      { key: "a", at: now - 3 * day },
      { key: "b", at: now - 2 * day },
      { key: "c", at: now - 1 * day },
    ];
    expect(sw.toDrop(entries, now).sort()).toEqual(["old"]);
    expect(sw.toDrop(entries, now, 2).sort()).toEqual(["a", "old"]);
  });
});

describe("offline note state", () => {
  test("a saved copy sets it, a live answer clears it, and listeners hear only changes", () => {
    let calls = 0;
    const off = subscribeOffline(() => calls++);
    setOffline(1000);
    setOffline(1000);
    expect(offlineSince()).toBe(1000);
    setOffline(null);
    expect(offlineSince()).toBeNull();
    expect(calls).toBe(2);
    off();
    setOffline(5);
    expect(calls).toBe(2);
    setOffline(null);
  });
  test("the saved time comes from the header; a missing or bad one is a live answer", () => {
    expect(savedTime(new Headers({ "x-em-pi-cached-at": "1700000000000" }))).toBe(1700000000000);
    expect(savedTime(new Headers())).toBeNull();
    expect(savedTime(new Headers({ "x-em-pi-cached-at": "soon" }))).toBeNull();
  });
});

describe("the dashboard being unreachable", () => {
  const { send } = require("../web/src/send.ts") as typeof import("../web/src/send.ts");
  const { isTunnelDown, isUnreachable } = require("../web/src/offline.ts") as typeof import("../web/src/offline.ts");
  const real = globalThis.fetch;
  const answer = (status: number, type: string) => async () => new Response("x", { status, headers: { "content-type": type } });

  test("the tunnel's error page and no answer set it; any real answer clears it", async () => {
    globalThis.fetch = answer(502, "text/html") as unknown as typeof fetch;
    await send("/api/panes");
    expect(isUnreachable()).toBe(true);
    globalThis.fetch = answer(200, "application/json") as unknown as typeof fetch;
    await send("/api/panes");
    expect(isUnreachable()).toBe(false);
    globalThis.fetch = (async () => { throw new TypeError("Load failed"); }) as unknown as typeof fetch;
    await send("/api/panes").catch(() => {});
    expect(isUnreachable()).toBe(true);
    globalThis.fetch = real;
  });
  test("only Cloudflare's 530 says the tunnel itself is down, and a later answer clears it", async () => {
    globalThis.fetch = answer(530, "text/html") as unknown as typeof fetch;
    await send("/api/panes");
    expect(isUnreachable()).toBe(true);
    expect(isTunnelDown()).toBe(true);
    globalThis.fetch = answer(502, "text/html") as unknown as typeof fetch;
    await send("/api/panes");
    expect(isUnreachable()).toBe(true);
    expect(isTunnelDown()).toBe(false);
    globalThis.fetch = answer(200, "application/json") as unknown as typeof fetch;
    await send("/api/panes");
    expect(isUnreachable()).toBe(false);
    globalThis.fetch = real;
  });
  test("the dashboard's own 502 with a JSON body is not an outage", async () => {
    globalThis.fetch = answer(502, "application/json") as unknown as typeof fetch;
    await send("/api/panes");
    expect(isUnreachable()).toBe(false);
    globalThis.fetch = real;
  });
});
