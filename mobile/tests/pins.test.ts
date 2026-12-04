import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { handlePins } from "../pin-routes.ts";
import { MAX_PINS, PinStore, parsePin, usePins } from "../pins.ts";

const dir = mkdtempSync(join(tmpdir(), "em-pi-pins-"));
afterAll(() => {
  usePins(null);
  rmSync(dir, { recursive: true, force: true });
});

const pin = (over: Record<string, unknown> = {}) => ({ session: "s1", id: "m1:0", at: 100, ts: "2026-12-03T10:00:00Z", kind: "user", snippet: "hello", ...over });

describe("parsePin", () => {
  test("keeps what it needs, tidies the snippet, and refuses anything else", () => {
    expect(parsePin(pin({ snippet: "  a\n\n  b  " }), 7)).toEqual({ session: "s1", id: "m1:0", at: 100, ts: "2026-12-03T10:00:00Z", kind: "user", snippet: "a b", pinnedAt: 7 });
    expect(parsePin(pin({ snippet: "x".repeat(900) }))!.snippet.length).toBe(200);
    for (const bad of [pin({ session: "../x" }), pin({ id: "" }), pin({ at: -1 }), pin({ at: 1.5 }), pin({ at: "5" }), pin({ kind: "tool" }), null, "text"]) expect(parsePin(bad)).toBeNull();
  });
});

describe("PinStore", () => {
  let file = "";
  let store: PinStore;
  beforeEach(() => {
    file = join(dir, `pins-${Math.random()}.json`);
    store = new PinStore(file);
  });

  test("lists a session's pins in conversation order, and pinning twice keeps one", () => {
    store.add(parsePin(pin({ id: "b:0", at: 300 }))!);
    store.add(parsePin(pin({ id: "a:0", at: 200 }))!);
    store.add(parsePin(pin({ id: "a:0", at: 200, snippet: "again" }))!);
    store.add(parsePin(pin({ session: "s2", id: "z:0" }))!);
    expect(store.list("s1").map((p) => p.id)).toEqual(["a:0", "b:0"]);
    expect(store.list("s1")[0]!.snippet).toBe("hello");
    expect(store.list("nope")).toEqual([]);
  });

  test("unpinning removes only that message, and what is stored survives a restart and is private", () => {
    store.add(parsePin(pin({ id: "a:0" }))!);
    store.add(parsePin(pin({ id: "b:0", at: 5 }))!);
    expect(store.remove("s1", "a:0")).toBe(true);
    expect(store.remove("s1", "a:0")).toBe(false);
    expect(new PinStore(file).list("s1").map((p) => p.id)).toEqual(["b:0"]);
    expect(statSync(file).mode & 0o777).toBe(0o600);
    expect(JSON.parse(readFileSync(file, "utf8"))).toHaveLength(1);
  });

  test("a full store refuses a new pin", () => {
    for (let i = 0; i < MAX_PINS; i++) expect(store.add(parsePin(pin({ id: `m${i}:0` }))!)).toBe(true);
    expect(store.add(parsePin(pin({ id: "extra:0" }))!)).toBe(false);
  });
});

describe("the pin routes", () => {
  const call = (method: string, path: string, body?: unknown, token: string | null = "t", auth = true) => {
    const u = new URL(`http://x${path}`);
    const headers: Record<string, string> = auth && token ? { authorization: `Bearer ${token}` } : {};
    return handlePins(new Request(u.href, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), u, token).then((r) => r!);
  };
  beforeEach(() => usePins(new PinStore(join(dir, `routes-${Math.random()}.json`))));

  test("pin, list, unpin", async () => {
    expect((await call("POST", "/api/pins", pin())).status).toBe(200);
    expect(((await (await call("GET", "/api/pins?session=s1")).json()) as { pins: { id: string }[] }).pins.map((p) => p.id)).toEqual(["m1:0"]);
    expect((await call("DELETE", "/api/pins?session=s1&id=m1%3A0")).status).toBe(200);
    expect(((await (await call("GET", "/api/pins?session=s1")).json()) as { pins: unknown[] }).pins).toEqual([]);
  });

  test("a bad pin is refused, and every call needs a sign-in", async () => {
    expect((await call("POST", "/api/pins", pin({ kind: "tool" }))).status).toBe(400);
    expect((await call("GET", "/api/pins?session=s1", undefined, "t", false)).status).toBe(401);
    expect((await call("POST", "/api/pins", pin(), "t", false)).status).toBe(401);
    expect((await call("DELETE", "/api/pins?session=s1&id=x", undefined, "t", false)).status).toBe(401);
    expect((await call("POST", "/api/pins", pin(), null)).status).toBe(403);
  });
});
