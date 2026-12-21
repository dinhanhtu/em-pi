import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isAuthed } from "../auth.ts";
import { DeviceStore, useDevices } from "../devices.ts";
import { deviceName, handlePairing, publicBase } from "../pair-routes.ts";
import { PairingCodes } from "../pairing.ts";

const dir = mkdtempSync(join(tmpdir(), "pairing-"));
afterAll(() => {
  useDevices(null);
  rmSync(dir, { recursive: true, force: true });
});

describe("pairing codes", () => {
  test("a code works once", () => {
    const codes = new PairingCodes();
    const { code } = codes.create();
    expect(codes.consume(code)).toBe(true);
    expect(codes.consume(code)).toBe(false);
  });

  test("a code expires, and an unknown one is refused", () => {
    let now = 1000;
    const codes = new PairingCodes(60_000, () => now);
    const { code, expiresIn } = codes.create();
    expect(expiresIn).toBe(60);
    now += 60_000;
    expect(codes.consume(code)).toBe(false);
    expect(codes.consume("nope")).toBe(false);
  });

  test("only so many codes are outstanding: the oldest is dropped", () => {
    const codes = new PairingCodes();
    const first = codes.create().code;
    for (let i = 0; i < 20; i++) codes.create();
    expect(codes.consume(first)).toBe(false);
  });
});

describe("paired devices", () => {
  test("a token verifies until its device is revoked, and the file holds no token", () => {
    const file = join(dir, "devices.json");
    const store = new DeviceStore(file);
    const { device, token } = store.add("Pixel");
    expect(store.verify(token)?.id).toBe(device.id);
    expect(store.verify(`${token}x`)).toBeNull();
    expect(store.verify("not-a-device-token")).toBeNull();
    expect(readFileSync(file, "utf8")).not.toContain(token);
    expect(new DeviceStore(file).verify(token)?.name).toBe("Pixel"); // survives a restart
    expect(store.revoke(device.id)).toBe(true);
    expect(store.verify(token)).toBeNull();
    expect(new DeviceStore(file).list()).toEqual([]);
    expect(store.revoke(device.id)).toBe(false);
  });

  test("lastSeen is refreshed only now and then", () => {
    let now = 0;
    const store = new DeviceStore(join(dir, "seen.json"), () => now);
    const { device, token } = store.add("a");
    now = 60_000;
    expect(store.verify(token)?.lastSeen).toBe(device.lastSeen);
    now = 11 * 60_000;
    expect(store.verify(token)?.lastSeen).toBe(now);
  });
});

describe("the pairing routes", () => {
  const MASTER = "master-token";
  const call = (method: string, path: string, headers: Record<string, string> = {}, token: string | null = MASTER) => {
    const u = new URL(`http://dash.test${path}`);
    return handlePairing(new Request(u.href, { method, headers }), u, token, dir).then((r) => r!);
  };
  const owner = { authorization: `Bearer ${MASTER}` };
  beforeEach(() => useDevices(new DeviceStore(join(dir, `routes-${Math.random()}.json`))));

  test("the whole flow: a code from the owner pairs a device that then signs in, and revoking cuts it off", async () => {
    const made = (await (await call("POST", "/api/pair", { ...owner, host: "dash.test", "x-forwarded-proto": "https" })).json()) as { url: string; expiresIn: number };
    expect(made.url).toMatch(/^https:\/\/dash\.test\/pair\?code=[\w-]{20,}$/);
    expect(made.url).not.toContain(MASTER);

    const pair = new URL(made.url);
    const redeemed = await call("GET", `${pair.pathname}${pair.search}&name=Pixel%207`, { "x-forwarded-proto": "https" });
    expect(redeemed.status).toBe(302);
    const cookie = redeemed.headers.get("set-cookie")!;
    expect(cookie).toMatch(/^dash_token=dev_[\w-]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=31536000; Secure$/);
    expect(cookie).not.toContain(MASTER);
    const deviceCookie = cookie.split(";")[0]!;

    const signedIn = new Request("http://dash.test/api/panes", { headers: { cookie: deviceCookie } });
    expect(isAuthed(signedIn, MASTER)).toBe(true);
    const list = (await (await call("GET", "/api/devices", { cookie: deviceCookie })).json()) as { devices: { id: string; name: string; current: boolean }[] };
    expect(list.devices.map((d) => [d.name, d.current])).toEqual([["Pixel 7", true]]);

    expect((await call("DELETE", `/api/devices/${list.devices[0]!.id}`, { cookie: deviceCookie })).status).toBe(200);
    expect(isAuthed(signedIn, MASTER)).toBe(false);
  });

  test("revoking the others keeps the device asking and signs the rest out; the shared token signs out all", async () => {
    const mint = async () => {
      const { url } = (await (await call("POST", "/api/pair", owner)).json()) as { url: string };
      return (await call("GET", `${new URL(url).pathname}${new URL(url).search}`)).headers.get("set-cookie")!.split(";")[0]!;
    };
    const [mine, other, third] = [await mint(), await mint(), await mint()];
    const alive = (cookie: string) => isAuthed(new Request("http://dash.test/api/panes", { headers: { cookie } }), MASTER);

    expect((await call("DELETE", "/api/devices")).status).toBe(401);
    const res = (await (await call("DELETE", "/api/devices", { cookie: mine })).json()) as { revoked: number };
    expect(res.revoked).toBe(2);
    expect([alive(mine), alive(other), alive(third)]).toEqual([true, false, false]);
    expect(((await (await call("DELETE", "/api/devices", { cookie: mine })).json()) as { revoked: number }).revoked).toBe(0);

    expect(((await (await call("DELETE", "/api/devices", owner)).json()) as { revoked: number }).revoked).toBe(1);
    expect(alive(mine)).toBe(false);
  });

  test("a code cannot be used twice, and a made-up one is refused", async () => {
    const { url } = (await (await call("POST", "/api/pair", owner)).json()) as { url: string };
    const path = `${new URL(url).pathname}${new URL(url).search}`;
    expect((await call("GET", path)).status).toBe(302);
    expect((await call("GET", path)).status).toBe(410);
    expect((await call("GET", "/pair?code=made-up")).status).toBe(410);
  });

  test("making a code needs a sign-in, and a paired device may make one for the next", async () => {
    expect((await call("POST", "/api/pair")).status).toBe(401);
    expect((await call("POST", "/api/pair", { authorization: "Bearer wrong" })).status).toBe(401);
    expect((await call("POST", "/api/pair", owner, null)).status).toBe(403); // no token configured: pairing is off
    const { url } = (await (await call("POST", "/api/pair", owner)).json()) as { url: string };
    const cookie = (await call("GET", `${new URL(url).pathname}${new URL(url).search}`)).headers.get("set-cookie")!.split(";")[0]!;
    expect((await call("POST", "/api/pair", { cookie })).status).toBe(200);
  });

  test("the secure address for a page on plain HTTP needs a sign-in", async () => {
    expect((await call("GET", "/api/public-url")).status).toBe(401);
    const got = (await (await call("GET", "/api/public-url", { ...owner, host: "dash.test", "x-forwarded-proto": "https" })).json()) as { url: string };
    expect(got.url).toBe("https://dash.test");
  });

  test("the device list and revoking need a sign-in; unknown ids are reported", async () => {
    expect((await call("GET", "/api/devices")).status).toBe(401);
    expect((await call("DELETE", "/api/devices/abc123")).status).toBe(401);
    expect((await call("DELETE", "/api/devices/abc123", owner)).status).toBe(404);
  });

  test("other paths are not for this module", async () => {
    const u = new URL("http://dash.test/api/panes");
    expect(await handlePairing(new Request(u.href), u, MASTER)).toBeNull();
  });
});

describe("addresses and names", () => {
  test("the address a phone uses: configured, else the one this request came to", () => {
    const u = new URL("http://127.0.0.1:4790/api/pair");
    const req = new Request(u.href, { headers: { host: "em-pi.ninosh.us", "x-forwarded-proto": "https" } });
    expect(publicBase(req, u, dir)).toBe("https://em-pi.ninosh.us");
    process.env.EM_PI_PUBLIC_URL = "https://phones.example/";
    try {
      expect(publicBase(req, u, dir)).toBe("https://phones.example");
    } finally {
      delete process.env.EM_PI_PUBLIC_URL;
    }
  });

  test("a device without a name gets one from its browser", () => {
    expect(deviceName("  Pixel 7 \n", "")).toBe("Pixel 7");
    expect(deviceName(null, "Mozilla/5.0 (Linux; Android 14)")).toBe("Android");
    expect(deviceName("", "Mozilla/5.0 (iPhone; CPU iPhone OS 17)")).toBe("iPhone");
    expect(deviceName(null, "curl/8")).toBe("Browser");
    expect(deviceName("x".repeat(100), "")).toHaveLength(40);
  });
});
