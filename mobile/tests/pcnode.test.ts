// The /pcnode proxy: mounted only with EM_PCNODE_URL, behind the dashboard
// token, injecting the sidecar bearer, rewriting upstream redirects, and
// failing with words when the sidecar is down. The upstream is a stub.

import { afterEach, beforeEach, expect, test } from "bun:test";
import { handlePcnode } from "../pcnode-routes.ts";

const realFetch = globalThis.fetch;
const saved = { url: process.env.EM_PCNODE_URL, tok: process.env.EM_PCNODE_TOKEN };

beforeEach(() => {
  process.env.EM_PCNODE_URL = "http://127.0.0.1:4799";
  process.env.EM_PCNODE_TOKEN = "pctok";
});
afterEach(() => {
  globalThis.fetch = realFetch;
  if (saved.url === undefined) delete process.env.EM_PCNODE_URL;
  else process.env.EM_PCNODE_URL = saved.url;
  if (saved.tok === undefined) delete process.env.EM_PCNODE_TOKEN;
  else process.env.EM_PCNODE_TOKEN = saved.tok;
});

const dash = (path: string, init?: RequestInit) =>
  new Request("http://dash" + path, { headers: { authorization: "Bearer dtok" }, ...init });

test("no EM_PCNODE_URL means the family is not mounted at all", async () => {
  delete process.env.EM_PCNODE_URL;
  const res = await handlePcnode(dash("/pcnode/"), new URL("http://dash/pcnode/"), "dtok");
  expect(res).toBeNull();
});

test("paths outside /pcnode are left to the other families", async () => {
  const res = await handlePcnode(dash("/api/panes"), new URL("http://dash/api/panes"), "dtok");
  expect(res).toBeNull();
});

test("an unauthenticated phone never reaches the sidecar", async () => {
  let hit = 0;
  globalThis.fetch = (() => {
    hit += 1;
    return Promise.resolve(new Response("nope"));
  }) as unknown as typeof fetch;
  const res = await handlePcnode(new Request("http://dash/pcnode/"), new URL("http://dash/pcnode/"), "dtok");
  expect(res?.status).toBe(401);
  expect(hit).toBe(0);
});

test("bare /pcnode moves you to the trailing slash so relative panel urls resolve", async () => {
  const res = await handlePcnode(dash("/pcnode"), new URL("http://dash/pcnode"), "dtok");
  expect(res?.status).toBe(301);
  expect(res?.headers.get("location")).toBe("http://dash/pcnode/");
});

test("the sidecar gets the injected bearer, not the dashboard one, and keeps the query", async () => {
  let seenUrl = "";
  let seenAuth = "";
  let seenCookie = "x";
  globalThis.fetch = ((u: string | URL | Request, init?: RequestInit) => {
    seenUrl = String(u);
    const h = new Headers(init?.headers);
    seenAuth = h.get("authorization") ?? "";
    seenCookie = h.get("cookie") ?? "";
    return Promise.resolve(new Response("{}", { status: 200, headers: { "content-type": "application/json" } }));
  }) as unknown as typeof fetch;
  const res = await handlePcnode(dash("/pcnode/api/state?x=1", { headers: { authorization: "Bearer dtok", cookie: "dash_token=dtok" } }), new URL("http://dash/pcnode/api/state?x=1"), "dtok");
  expect(seenUrl).toBe("http://127.0.0.1:4799/api/state?x=1");
  expect(seenAuth).toBe("Bearer pctok");
  expect(seenCookie).toBe("");
  expect(res?.status).toBe(200);
  expect(res?.headers.get("content-type")).toBe("application/json");
});

test("upstream redirects stay inside /pcnode", async () => {
  globalThis.fetch = (() =>
    Promise.resolve(new Response(null, { status: 303, headers: { location: "/unlock" } }))) as unknown as typeof fetch;
  const res = await handlePcnode(dash("/pcnode/"), new URL("http://dash/pcnode/"), "dtok");
  expect(res?.status).toBe(303);
  expect(res?.headers.get("location")).toBe("/pcnode/unlock");
});

test("a dead sidecar answers with words a person can act on", async () => {
  globalThis.fetch = (() => Promise.reject(new Error("connect ECONNREFUSED"))) as unknown as typeof fetch;
  const res = await handlePcnode(dash("/pcnode/api/state"), new URL("http://dash/pcnode/api/state"), "dtok");
  expect(res?.status).toBe(502);
  const body = (await res?.json()) as { error: string };
  expect(body.error).toContain("pcnode");
});

test("a POST body is forwarded with its content type", async () => {
  let seenMethod = "";
  let seenBody = "";
  let seenType = "";
  globalThis.fetch = (async (u: string | URL | Request, init?: RequestInit) => {
    seenMethod = String(init?.method);
    seenBody = init?.body ? await new Response(init.body as ReadableStream).text() : "";
    seenType = new Headers(init?.headers).get("content-type") ?? "";
    return new Response('{"ok":true}');
  }) as unknown as typeof fetch;
  const res = await handlePcnode(
    dash("/pcnode/api/volume", { method: "POST", headers: { authorization: "Bearer dtok", "content-type": "application/json" }, body: '{"pct":50}' }),
    new URL("http://dash/pcnode/api/volume"),
    "dtok",
  );
  expect(res?.status).toBe(200);
  expect(seenMethod).toBe("POST");
  expect(seenType).toBe("application/json");
  expect(seenBody).toContain("50");
});

test("encoding headers never cross the proxy twice", async () => {
  let sawAcceptEncoding: string | null = "unset";
  globalThis.fetch = (async (_u: unknown, init?: { headers?: Headers }) => {
    sawAcceptEncoding = init?.headers?.get("accept-encoding") ?? null;
    return new Response("<html>panel</html>", {
      headers: { "content-type": "text/html", "content-encoding": "br", "content-length": "999" },
    });
  }) as unknown as typeof fetch;
  const res = await handlePcnode(
    dash("/pcnode/", { headers: { authorization: "Bearer dtok", "accept-encoding": "gzip, br" } }),
    new URL("http://dash/pcnode/"),
    "dtok",
  );
  expect(await res?.text()).toBe("<html>panel</html>");
  expect(res?.headers.get("content-encoding")).toBeNull();
  expect(res?.headers.get("content-length")).toBeNull();
  expect(sawAcceptEncoding).toBeNull();
});
