// The Pi panel's server half: `/pi/*` is the Pi's own dashboard proxied under this app's origin, so every
// root-absolute URL it emits has to be moved under the prefix — a link the Pi wrote to /library must land back in
// the proxy, and a form's redirect must not leave the panel.

import { afterAll, afterEach, beforeAll, expect, test } from "bun:test";
import type { Server } from "bun";
import { handlePiDash, handlePiSocket, inPi, meterSocketUpstream, rewriteHtml, rewriteLocation, rewriteManifest, UNREACHABLE, upstreamPath } from "../pi-routes.ts";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { keepBundle, keptBundle, pruneBundles } from "../pi-bundle-disk.ts";
import { piPanelNote } from "../web/src/logic.ts";

const saved = process.env.EM_PI_URL;
// The panel sits behind the same sign-in as every other write-able route (a proxy is read-and-act), so a test request
// carries the token the way the phone's cookie does.
const TOKEN = "pi-test-token";

const call = (path: string, init: RequestInit = {}) =>
  handlePiDash(
    new Request(`http://app.example${path}`, { ...init, headers: { authorization: `Bearer ${TOKEN}`, ...(init.headers ?? {}) } }),
    new URL(`http://app.example${path}`),
    TOKEN,
  );
let pi: Server<undefined> | null = null;
let base = "";
let seen = { path: "", method: "", host: "" };
let wasmHits = 0;
const cacheDir = mkdtempSync(join(tmpdir(), "pi-bundle-"));
process.env.EM_PI_BUNDLE_DIR = cacheDir;

beforeAll(() => {
  pi = Bun.serve({
    port: 0,
    fetch(req) {
      const url = new URL(req.url);
      seen = { path: url.pathname + url.search, method: req.method, host: req.headers.get("host") ?? "" };
      if (url.pathname === "/") {
        return new Response(
          `<!DOCTYPE html><html><head><link rel="stylesheet" href="/style.css"><link rel="manifest" href="/manifest.webmanifest"></head>` +
            `<body><a href="/library">Library</a><section data-live="/frag/now" data-interval="3000">x</section>` +
            `<img src="/art?placeholder=1"><a href="//elsewhere.example/x">off</a></body></html>`,
          { headers: { "content-type": "text/html; charset=utf-8" } },
        );
      }
      if (url.pathname === "/manifest.webmanifest") {
        return new Response(`{"name":"pi-dash","start_url":"/","scope":"/","icons":[{"src":"/icon-192.png"}]}`, {
          headers: { "content-type": "application/manifest+json" },
        });
      }
      if (url.pathname === "/dx/ab12/pi-dash_bg.wasm") {
        wasmHits++;
        return new Response(new Uint8Array([0, 97, 115, 109]), { headers: { "content-type": "application/wasm" } });
      }
      if (url.pathname === "/action") return new Response(null, { status: 303, headers: { location: "/" } });
      return new Response("missing", { status: 404 });
    },
  });
  base = `http://127.0.0.1:${pi.port}`;
  process.env.EM_PI_URL = `${base}/`;
});

afterEach(() => {
  process.env.EM_PI_URL = `${base}/`;
});

afterAll(() => {
  rmSync(cacheDir, { recursive: true, force: true });
  delete process.env.EM_PI_BUNDLE_DIR;
  pi?.stop(true);
  if (saved === undefined) delete process.env.EM_PI_URL;
  else process.env.EM_PI_URL = saved;
});

test("only the panel's own paths are proxied", () => {
  expect(inPi("/pi")).toBe(true);
  expect(inPi("/pi/")).toBe(true);
  expect(inPi("/pi/library/x")).toBe(true);
  expect(inPi("/piper")).toBe(false);
  expect(inPi("/pins")).toBe(false);
  expect(upstreamPath("/pi")).toBe("/");
  expect(upstreamPath("/pi/")).toBe("/");
  expect(upstreamPath("/pi/library/x")).toBe("/library/x");
});

test("root-absolute attributes move under the prefix, and nothing else does", () => {
  const out = rewriteHtml(`<a href="/library">L</a><section data-live="/frag/now"></section><img src="/art?placeholder=1"><a href="//cdn/x">c</a><a href="/pi/kept">k</a><form action="/act?x=1"></form>`);
  expect(out).toContain(`href="/pi/library"`);
  expect(out).toContain(`data-live="/pi/frag/now"`);
  expect(out).toContain(`src="/pi/art?placeholder=1"`);
  expect(out).toContain(`action="/pi/act?x=1"`);
  expect(out).toContain(`href="//cdn/x"`); // protocol-relative is another host: leave it
  expect(out).toContain(`href="/pi/kept"`); // already prefixed once, not twice
});

test("the wasm client's import and its runtime fetches land back in the proxy", async () => {
  const out = rewriteHtml(`<html><head><title>x</title></head><body><script type="module">import init from "/dx/ab12/pi-dash.js";init("/dx/ab12/pi-dash_bg.wasm")</script></body></html>`);
  expect(out).toContain(`from "/pi/dx/ab12/pi-dash.js"`);
  expect(out).toContain(`init("/pi/dx/ab12/pi-dash_bg.wasm")`);
  // The shim leads the head, before any module can run, and is not rewritten itself.
  expect(out.indexOf("window.fetch=")).toBeGreaterThan(out.indexOf("<head>"));
  expect(out.indexOf("window.fetch=")).toBeLessThan(out.indexOf(`type="module"`));
  // Run the shim against a fake window: it moves a root-absolute request and leaves the rest.
  const shim = out.match(/<script>(\(function\(\)\{var P=[\s\S]*?)<\/script>/)![1]!;
  const seen: string[] = [];
  const win = { fetch: (i: unknown) => (seen.push(String(i)), Promise.resolve(new Response("ok"))) };
  new Function("window", "location", "URL", "Request", shim)(win, { href: "http://app.example/pi/system", origin: "http://app.example" }, URL, Request);
  await win.fetch("/api/panel_audio");
  await win.fetch("/pi/act/audio/delay");
  await win.fetch("http://other.example/x");
  await win.fetch("http://app.example/act/audio/mute?x=1");
  expect(seen).toEqual(["/pi/api/panel_audio", "/pi/act/audio/delay", "http://other.example/x", "/pi/act/audio/mute?x=1"]);
});

test("a redirect to the Pi's root stays inside the panel", () => {
  expect(rewriteLocation("/")).toBe("/pi/");
  expect(rewriteLocation("/library")).toBe("/pi/library");
  expect(rewriteLocation("/pi/library")).toBe("/pi/library");
  expect(rewriteLocation("//other.example/x")).toBe("//other.example/x");
  expect(rewriteLocation("https://other.example/x")).toBe("https://other.example/x");
});

test("the manifest's own paths are prefixed", () => {
  const out = rewriteManifest(`{"start_url":"/","scope":"/","icons":[{"src":"/icon-192.png"},{"src":"/pi/kept.png"}]}`);
  expect(out).toContain(`"start_url":"/pi/"`);
  expect(out).toContain(`"scope":"/pi/"`);
  expect(out).toContain(`"src":"/pi/icon-192.png"`);
  expect(out).toContain(`"src":"/pi/kept.png"`);
});

test("the proxy fetches the Pi's own root and rewrites the page it got", async () => {
  const res = await call("/pi/");
  expect(res?.status).toBe(200);
  expect(seen.path).toBe("/");
  expect(seen.host).not.toContain("app.example"); // the Pi sees its own address, not the phone's
  const html = await res!.text();
  expect(html).toContain(`href="/pi/library"`);
  expect(html).toContain(`href="/pi/style.css"`);
  expect(html).toContain(`data-live="/pi/frag/now"`);
});

test("a subpath and its query reach the Pi unchanged, and its 303 comes back rewritten", async () => {
  const page = await call("/pi/library/rock?sort=name");
  expect(page?.status).toBe(404); // the stub Pi has no such page: the path still had to be forwarded as itself
  expect(seen.path).toBe("/library/rock?sort=name");
  const post = await call("/pi/action", { method: "POST", body: "x=1" });
  expect(post?.status).toBe(303);
  expect(post?.headers.get("location")).toBe("/pi/");
});

test("the panel's path without its slash is sent to the slashed one", async () => {
  const res = await call("/pi");
  expect(res?.status).toBe(301);
  expect(res?.headers.get("location")).toBe("http://app.example/pi/");
});

test("an unreachable Pi is words the panel can show, not a stack trace", async () => {
  process.env.EM_PI_URL = "http://127.0.0.1:1"; // nothing listens there
  const res = await call("/pi/");
  expect(res?.status).toBe(502);
  const body: unknown = await res!.json();
  const error = body !== null && typeof body === "object" && "error" in body && typeof body.error === "string" ? body.error : null;
  expect(error).toBe(UNREACHABLE);
});

test("with no Pi configured the family is absent, so another route may answer", async () => {
  delete process.env.EM_PI_URL;
  expect(await call("/pi/")).toBeNull();
});

test("what the panel says instead of a frame", () => {
  expect(piPanelNote(200, null)).toBeNull();
  expect(piPanelNote(304, null)).toBeNull();
  expect(piPanelNote(502, UNREACHABLE)).toBe(UNREACHABLE);
  expect(piPanelNote(500, null)).toContain("isn't answering");
  expect(piPanelNote(null, null)).toContain("can't be reached");
  expect(piPanelNote(401, null)).toContain("Signed out");
});
test("a bundle fetched from the Pi is kept on disk, so a restart does not fetch it again", async () => {
  const first = await call("/pi/dx/ab12/pi-dash_bg.wasm");
  expect(new Uint8Array(await first!.arrayBuffer()).length).toBe(4);
  expect(wasmHits).toBe(1);
  expect(keptBundle("/pi/dx/ab12/pi-dash_bg.wasm")?.body).toEqual(new Uint8Array([0, 97, 115, 109]));
  expect(keptBundle("/pi/dx/ab12/pi-dash_bg.wasm")?.type).toBe("application/wasm");
});

test("a new deploy's hash prunes the last one's files and nothing under its own", () => {
  keepBundle("/pi/dx/old1/pi-dash_bg.wasm", new Uint8Array([1]));
  keepBundle("/pi/dx/ab12/snippets/x.js", new Uint8Array([2]));
  pruneBundles("ab12");
  expect(keptBundle("/pi/dx/old1/pi-dash_bg.wasm")).toBeNull();
  expect(keptBundle("/pi/dx/ab12/snippets/x.js")?.body).toEqual(new Uint8Array([2]));
  expect(readdirSync(cacheDir).every((name) => name.startsWith("ab12__"))).toBe(true);
});

test("the panel tells the phone the Pi's own address, or that there is none", async () => {
  process.env.EM_PI_DIRECT_URL = " https://pi.tail.ts.net ";
  expect(await (await call("/pi/_direct"))!.json()).toEqual({ url: "https://pi.tail.ts.net" });
  delete process.env.EM_PI_DIRECT_URL;
  expect(await (await call("/pi/_direct"))!.json()).toEqual({ url: null });
  expect(seen.path).not.toBe("/_direct"); // answered here, never asked of the Pi
});

test("the meter socket is relayed to the Pi's own socket and nothing else is", () => {
  expect(meterSocketUpstream("http://pi:8080", "/pi/meter/ws")).toBe("ws://pi:8080/meter/ws");
  expect(meterSocketUpstream("https://pi.example", "/pi/meter/ws")).toBe("wss://pi.example/meter/ws");
  expect(meterSocketUpstream("http://pi:8080", "/pi/dx/anything")).toBeNull();
  expect(meterSocketUpstream("", "/pi/meter/ws")).toBeNull();
});

test("a plain request for the meter socket is left to the proxy, and an unauthenticated upgrade is refused", () => {
  const srv = { upgrade: () => true };
  const url = new URL("http://em/pi/meter/ws");
  expect(handlePiSocket(new Request(url.href), url, srv, "tok")).toBeNull();
  const upgrade = new Request(url.href, { headers: { upgrade: "websocket" } });
  const answer = handlePiSocket(upgrade, url, srv, "tok");
  expect(answer instanceof Response && answer.status).toBe(401);
});
