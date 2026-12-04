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
    for (const bad of [pin({ session: "../x" }), pin({ id: "" }), pin({ at: -1 }), pin({ at: 1.5 }), pin({ at: "5" }), pin({ kind: "marker" }), pin({ kind: 3 }), null, "text"]) expect(parsePin(bad)).toBeNull();
  });

  test("tool calls and tool results can be pinned like messages", () => {
    for (const kind of ["tool", "result"] as const) expect(parsePin(pin({ kind }), 7)!.kind).toBe(kind);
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
    expect((await call("POST", "/api/pins", pin({ kind: "marker" }))).status).toBe(400);
    expect((await call("GET", "/api/pins?session=s1", undefined, "t", false)).status).toBe(401);
    expect((await call("POST", "/api/pins", pin(), "t", false)).status).toBe(401);
    expect((await call("DELETE", "/api/pins?session=s1&id=x", undefined, "t", false)).status).toBe(401);
    expect((await call("POST", "/api/pins", pin(), null)).status).toBe(403);
  });
});

describe("pins across sessions", () => {
  test("every pin is listed, most recently pinned first, with the session's project and title", () => {
    const store = new PinStore(join(dir, `all-${Math.random()}.json`));
    store.add(parsePin(pin({ session: "s1", id: "a:0", project: "em", title: "  Fix\nthe   build " }), 10)!);
    store.add(parsePin(pin({ session: "s2", id: "b:0" }), 30)!);
    store.add(parsePin(pin({ session: "s1", id: "c:0", at: 5, project: "x".repeat(500) }), 20)!);
    const all = store.listAll();
    expect(all.map((p) => p.id)).toEqual(["b:0", "c:0", "a:0"]);
    expect(all[2]).toMatchObject({ project: "em", title: "Fix the build" });
    expect(all[1]!.project!.length).toBe(120);
    expect("project" in all[0]!).toBe(false);
  });

  test("a sub-agent's session id (which contains ~) can be pinned", () => {
    expect(parsePin(pin({ session: "abc--worker~sub" }))).not.toBeNull();
  });

  test("GET ?all=1 needs a sign-in and lists every session", async () => {
    usePins(new PinStore(join(dir, `allroute-${Math.random()}.json`)));
    const get = (auth: boolean) => {
      const u = new URL("http://x/api/pins?all=1");
      return handlePins(new Request(u.href, { headers: auth ? { authorization: "Bearer t" } : {} }), u, "t").then((r) => r!);
    };
    for (const s of ["s1", "s2"]) await handlePins(new Request("http://x/api/pins", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify(pin({ session: s })) }), new URL("http://x/api/pins"), "t");
    expect((await get(false)).status).toBe(401);
    expect(((await (await get(true)).json()) as { pins: unknown[] }).pins).toHaveLength(2);
  });
});
