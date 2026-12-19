import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isAuthed, matchesMaster } from "../auth.ts";
import { DeviceStore, useDevices } from "../devices.ts";
import { AttemptLimiter, clientKey } from "../login-limit.ts";
import { handleLogin, throttleGuesses } from "../login-routes.ts";

const TOKEN = "master-token-0123456789abcdef";
const dir = mkdtempSync(join(tmpdir(), "login-"));
let store: DeviceStore;
beforeEach(() => {
  store = new DeviceStore(join(dir, `devices-${Math.random()}.json`));
  useDevices(store);
});
afterAll(() => {
  useDevices(null);
  rmSync(dir, { recursive: true, force: true });
});

const form = (token: string, headers: Record<string, string> = {}) =>
  new Request("http://dash.local/login", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded", ...headers }, body: new URLSearchParams({ token }) });
const login = (req: Request, peer = "10.0.0.5", limiter = new AttemptLimiter()) => handleLogin(req, new URL(req.url), TOKEN, peer, limiter) as Promise<Response>;

describe("shared-token compare", () => {
  test("equal tokens match; a prefix, an extension and a different length do not, without throwing", () => {
    expect(matchesMaster(TOKEN, TOKEN)).toBe(true);
    expect(matchesMaster(TOKEN.slice(0, -1), TOKEN)).toBe(false);
    expect(matchesMaster(`${TOKEN}x`, TOKEN)).toBe(false);
    expect(matchesMaster("", TOKEN)).toBe(false);
  });
});

describe("POST /login", () => {
  test("a good token sets a revocable device cookie, never the shared token", async () => {
    const res = await login(form(TOKEN, { "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Firefox/120.0" }));
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/");
    const cookie = res.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^dash_token=dev_[^;]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=2592000$/);
    expect(cookie).not.toContain(TOKEN);
    const dev = cookie.split(";")[0]!;
    expect(isAuthed(new Request("http://x/", { headers: { cookie: dev } }), TOKEN)).toBe(true);
    const id = store.list()[0]!.id;
    store.revoke(id);
    expect(isAuthed(new Request("http://x/", { headers: { cookie: dev } }), TOKEN)).toBe(false);
  });

  test("the cookie is Secure when the tunnel says https", async () => {
    const res = await login(form(TOKEN, { "x-forwarded-proto": "https" }));
    expect(res.headers.get("set-cookie")).toEndWith("; Secure");
  });

  test("a JSON body works too, and a wrong token is a 401 with no cookie", async () => {
    const ok = await login(new Request("http://dash.local/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token: TOKEN }) }));
    expect(ok.status).toBe(303);
    const bad = await login(form("nope"));
    expect(bad.status).toBe(401);
    expect(bad.headers.get("set-cookie")).toBeNull();
    expect(store.list()).toHaveLength(1);
  });

  test("a GET never signs in, even with the right token in the query string", async () => {
    const req = new Request(`http://dash.local/login?token=${TOKEN}`);
    const res = await login(req);
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(await res.text()).toContain('method="POST"');
    expect(store.list()).toHaveLength(0);
  });

  test("other paths are not login routes, other methods are refused", async () => {
    expect(await handleLogin(new Request("http://x/pair"), new URL("http://x/pair"), TOKEN, "10.0.0.5")).toBeNull();
    expect((await login(new Request("http://dash.local/login", { method: "PUT" }))).status).toBe(405);
  });

  test("the old master-token cookie no longer signs a browser in", () => {
    expect(isAuthed(new Request("http://x/", { headers: { cookie: `dash_token=${TOKEN}` } }), TOKEN)).toBe(false);
    expect(isAuthed(new Request("http://x/", { headers: { authorization: `Bearer ${TOKEN}` } }), TOKEN)).toBe(true);
  });
});

describe("failed-login limit", () => {
  test("429 with Retry-After after the allowed wrong tries; a good token is refused while blocked; it resets with time", async () => {
    let now = 0;
    const limiter = new AttemptLimiter(3, 60_000, () => now);
    expect((await login(form("a"), "10.0.0.5", limiter)).status).toBe(401);
    expect((await login(form("b"), "10.0.0.5", limiter)).status).toBe(401);
    const third = await login(form("c"), "10.0.0.5", limiter);
    expect(third.status).toBe(429);
    expect(Number(third.headers.get("retry-after"))).toBeGreaterThan(0);
    const blocked = await login(form(TOKEN), "10.0.0.5", limiter);
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("set-cookie")).toBeNull();
    expect((await login(form("x"), "10.0.0.6", limiter)).status).toBe(401); // another client is unaffected
    now = 60_000;
    expect((await login(form(TOKEN), "10.0.0.5", limiter)).status).toBe(303);
  });

  test("a good login clears the count", async () => {
    const limiter = new AttemptLimiter(3, 60_000);
    await login(form("a"), "10.0.0.5", limiter);
    await login(form("b"), "10.0.0.5", limiter);
    expect((await login(form(TOKEN), "10.0.0.5", limiter)).status).toBe(303);
    expect((await login(form("c"), "10.0.0.5", limiter)).status).toBe(401);
  });

  test("a forged cf-connecting-ip on a direct connection does not move the count to a fresh client", async () => {
    const limiter = new AttemptLimiter(2, 60_000);
    for (let i = 0; i < 2; i++) await login(form("bad", { "cf-connecting-ip": `1.2.3.${i}` }), "10.0.0.5", limiter);
    const res = await login(form("bad", { "cf-connecting-ip": "9.9.9.9" }), "10.0.0.5", limiter);
    expect(res.status).toBe(429);
  });

  test("behind the local proxy the forwarded client is the one counted", () => {
    const via = (h: Record<string, string>) => clientKey(new Request("http://x/", { headers: h }), "127.0.0.1");
    expect(via({ "cf-connecting-ip": "1.2.3.4" })).toBe("1.2.3.4");
    expect(via({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" })).toBe("1.2.3.4");
    expect(via({})).toBe("127.0.0.1");
  });

  test("an IPv6 client is counted by its /64, an IPv4-mapped one as IPv4", () => {
    const r = new Request("http://x/");
    expect(clientKey(r, "2001:db8:1:2:aaaa::1")).toBe(clientKey(r, "2001:db8:1:2:bbbb::2"));
    expect(clientKey(r, "2001:db8:1:2::1")).not.toBe(clientKey(r, "2001:db8:1:3::1"));
    expect(clientKey(r, "::ffff:10.0.0.5")).toBe("10.0.0.5");
  });

  test("the table does not grow without bound", () => {
    const limiter = new AttemptLimiter(2, 60_000, () => 0, 5);
    for (let i = 0; i < 50; i++) limiter.fail(`k${i}`);
    limiter.fail("last");
    limiter.fail("last");
    expect(limiter.retryAfter("last")).toBeGreaterThan(0);
    expect(limiter.retryAfter("k0")).toBe(0); // evicted, so it is forgiven rather than remembered forever
  });
});

describe("wrong Bearer guesses", () => {
  const bearer = (v: string) => new Request("http://dash.local/api/panes", { headers: { authorization: `Bearer ${v}` } });

  test("a wrong shared token spends the same budget and ends in 429 with Retry-After", () => {
    const limiter = new AttemptLimiter(2, 60_000);
    expect(throttleGuesses(bearer("guess1"), TOKEN, "10.0.0.5", limiter)).toBeNull();
    const res = throttleGuesses(bearer("guess2"), TOKEN, "10.0.0.5", limiter)!;
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).not.toBeNull();
    expect(throttleGuesses(bearer(TOKEN), TOKEN, "10.0.0.5", limiter)).toBeNull(); // the real token is never blocked
  });

  test("a revoked device token is not a guess at the shared token", () => {
    const limiter = new AttemptLimiter(1, 60_000);
    for (let i = 0; i < 5; i++) expect(throttleGuesses(bearer("dev_stale"), TOKEN, "10.0.0.5", limiter)).toBeNull();
    expect(throttleGuesses(new Request("http://x/"), TOKEN, "10.0.0.5", limiter)).toBeNull();
  });
});
