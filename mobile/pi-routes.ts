// /pi/* — the Pi's own dashboard (the raspberry-pi-3b repo's pi-dash), proxied under this app's own origin.
//
// It is proxied rather than framed at the Pi's own address for two reasons: a phone away from home reaches em-pi
// through its tunnel and nothing else (the Pi's address is tailnet-only, and a phone without Tailscale cannot resolve
// it at all), and a cross-origin frame is a box this page may not read or explain. Behind this proxy the panel needs
// no Tailscale, no LAN route to the Pi and no second password — only the session the app already has.
//
// The Pi serves its pages at its own root and every URL it emits is root-absolute (`href="/library"`,
// `data-live="/frag/now"`, `src="/art?…"`), so HTML attribute values and upstream redirects gain the prefix here; the
// manifest is the one JSON body that names paths. The stylesheet, the artwork and the poller are passed through
// untouched — the poller's own fetch URL comes from `data-live`, which the rewrite already moved. The client bundle's
// import path moves the same way and a small `fetch` shim, injected first in the head, moves its runtime requests.
//
// With EM_PI_URL unset the whole family is absent and the panel says the Pi is not configured.

import { requireWrite } from "./auth.ts";
import { keepBundle, keptBundle, pruneBundles } from "./pi-bundle-disk.ts";
import type { WsData } from "./terminal-routes.ts";

export const PREFIX = "/pi";

/** What a panel says when the Pi itself cannot be reached: the proxy could not open a connection at all. */
export const UNREACHABLE = "The Pi dashboard is not answering. Check the Pi is powered and on the network, then retry.";

const BASE_HEADERS: Record<string, true> = {
  host: true,
  connection: true,
  "keep-alive": true,
  upgrade: true,
  "content-length": true,
  "transfer-encoding": true,
  authorization: true,
  cookie: true,
  // The phone's own encoding list is not the Pi's to answer: Bun decodes the fetch response but keeps its
  // content-encoding header, and the dashboard then compresses the decoded bytes again — a browser would
  // brotli-decode plain HTML and hang. The proxy asks the Pi for gzip itself.
  "accept-encoding": true,
};

function upstreamBase(): string {
  return (process.env.EM_PI_URL ?? "").trim().replace(/\/+$/, "");
}

/** Whether a path belongs to the panel at all: `/pi`, `/pi/…`, never a path that merely starts with those letters. */
export function inPi(pathname: string): boolean {
  return pathname === PREFIX || pathname.startsWith(`${PREFIX}/`);
}

/** The Pi's own path for a proxied one: `/pi` and `/pi/` are its root, `/pi/library/x` its `/library/x`. */
export function upstreamPath(pathname: string): string {
  const rest = pathname.slice(PREFIX.length);
  return rest === "" || rest === "/" ? "/" : rest;
}

/** Root-absolute attribute values gain the prefix, so a link the Pi wrote lands back in the proxy. Values that
 * already carry it and protocol-relative `//host` URLs are left alone. */
const ABSOLUTE_ATTR = /(\s(?:href|src|action|data-live)\s*=\s*)(["'])\/(?!\/|pi\/)/gi;

/** The dashboard's client is a wasm bundle imported from an inline module (`import init from "/dx/<hash>/pi-dash.js"`),
 * and a script body is not an attribute: the import path moves under the prefix by its own rule. */
const MODULE_IMPORT = /(["'])\/dx\//g;

/** After the bundle starts, it reaches the Pi with `fetch` on root-absolute paths - its server functions, its action
 * posts, its fragment polls - none of which carry an attribute the rewrite above could move. This shim, running before
 * any of that, moves a same-origin root-absolute request under the prefix. A `Request` object is rebuilt from its bytes: `new Request(url, request)` would hand `fetch` the old body *stream*, which a plain HTTP/1.1 fetch refuses ("Failed to fetch"), so every action post would fail. It leaves other hosts and `/pi/...` alone. It also names
 * the prefix for the client's router (`window.__pi_dash_base`), which has to strip it from the address to find a page. */
const FETCH_SHIM = `<script>(function(){var P="${PREFIX}",f=window.fetch;window.__pi_dash_base=P;function m(u){try{var a=new URL(u,location.href);if(a.origin===location.origin&&a.pathname.indexOf(P+"/")!==0&&a.pathname!==P)return P+a.pathname+a.search+a.hash}catch(e){}return null}window.fetch=function(i,o){var u=typeof i==="string"?i:i instanceof URL?i.href:i&&i.url,n=u&&m(u),t=this;if(!n)return f.call(t,i,o);if(typeof i==="string"||i instanceof URL)return f.call(t,n,o);return i.clone().arrayBuffer().then(function(b){return f.call(t,new Request(n,{method:i.method,headers:i.headers,body:b.byteLength?b:undefined,credentials:i.credentials,cache:i.cache,redirect:i.redirect,referrer:i.referrer,signal:i.signal}),o)})}})()</script>`;

export function rewriteHtml(html: string): string {
  const moved = html.replace(ABSOLUTE_ATTR, `$1$2${PREFIX}/`).replace(MODULE_IMPORT, `$1${PREFIX}/dx/`);
  // A page with no <head> is not one the Pi emits, but the shim must still lead it.
  return /<head[^>]*>/i.test(moved) ? moved.replace(/<head[^>]*>/i, (head) => `${head}${FETCH_SHIM}`) : FETCH_SHIM + moved;
}

/** A redirect to one of the Pi's own root paths has to come back through the prefix, or the frame leaves the panel. */
export function rewriteLocation(location: string): string {
  const named = location.startsWith("/") && !location.startsWith("//") && !location.startsWith(`${PREFIX}/`);
  return named ? `${PREFIX}${location}` : location;
}

/** The manifest names the Pi's root in `start_url`, `scope` and every icon: inside the proxy those are prefixed too. */
export function rewriteManifest(json: string): string {
  return json.replace(/("(?:start_url|scope|src)"\s*:\s*")\/(?!\/|pi\/)/g, `$1${PREFIX}/`);
}

/** The client bundle lives under `/dx/<content hash>/`: the same bytes forever, 3 MB of wasm that the Pi can take
 * minutes to serve over a slow link. It is fetched from the Pi once, kept on disk (`pi-bundle-disk.ts`) so a restart of
 * this server does not fetch it again, and sent gzipped with a year-long cache lifetime. */
const bundle = new Map<string, Promise<{ body: Uint8Array<ArrayBuffer>; type: string; zipped?: Uint8Array<ArrayBuffer> } | null>>();

function isBundle(pathname: string): boolean {
  return /^\/pi\/dx\/[0-9a-f]+\//.test(pathname);
}

function fetchBundle(base: string, pathname: string, headers: Headers) {
  let held = bundle.get(pathname);
  if (!held) {
    held = (async () => {
      const kept = keptBundle(pathname);
      if (kept) return kept;
      try {
        // The Pi sends its big files gzipped; Bun decodes them, and the transfer is a third of the size.
        const asked = new Headers(headers);
        asked.set("accept-encoding", "gzip");
        const got = await fetch(base + upstreamPath(pathname), { headers: asked });
        if (!got.ok) return null;
        const fetched = { body: new Uint8Array(await got.arrayBuffer()), type: got.headers.get("content-type") ?? "application/octet-stream" };
        keepBundle(pathname, fetched.body);
        pruneBundles(pathname.split("/")[3] ?? "");
        return fetched;
      } catch {
        return null;
      }
    })();
    bundle.set(pathname, held);
    // A failed fetch is not remembered: the next request asks the Pi again.
    void held.then((value) => value || bundle.delete(pathname));
  }
  return held;
}

/** The bundle a page names is started on its way before the browser asks, so the wait overlaps the page load. */
function warmBundle(base: string, html: string): void {
  const wasm = html.match(/\/pi\/dx\/[0-9a-f]+\/[\w.-]+\.wasm/)?.[0];
  if (wasm && !bundle.has(wasm)) void fetchBundle(base, wasm, new Headers());
}

/** Fetch the Pi's page and start its bundle on its way, so the first phone to open the panel after a deploy (or after
 * this server restarted) finds it ready. Quiet when the Pi is down: the next call tries again. */
export async function warmPi(): Promise<void> {
  const base = upstreamBase();
  if (!base) return;
  try {
    const html = await (await fetch(`${base}/`, { signal: AbortSignal.timeout(60_000) })).text();
    warmBundle(base, rewriteHtml(html));
  } catch {
    /* the Pi is not answering */
  }
}

export async function handlePiDash(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const base = upstreamBase();
  if (!base) return null;
  if (!inPi(url.pathname)) return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  if (url.pathname === PREFIX) return Response.redirect(`${url.origin}${PREFIX}/`, 301);
  // The Pi's own address, for a phone that can reach it without this host (see web/src/piDirect.ts).
  if (url.pathname === `${PREFIX}/_direct`) return Response.json({ url: (process.env.EM_PI_DIRECT_URL ?? "").trim() || null });
  const headers = new Headers();
  for (const [key, value] of req.headers) if (!BASE_HEADERS[key.toLowerCase()]) headers.set(key, value);
  if (req.method === "GET" && isBundle(url.pathname)) {
    const got = await fetchBundle(base, url.pathname, headers);
    if (!got) return Response.json({ ok: false, error: UNREACHABLE }, { status: 502 });
    const out = new Headers({ "content-type": got.type, "cache-control": "public, max-age=31536000, immutable" });
    const squeeze = /\bgzip\b/.test(req.headers.get("accept-encoding") ?? "") && /wasm|javascript/.test(got.type);
    if (squeeze) out.set("content-encoding", "gzip");
    if (squeeze) got.zipped ??= Bun.gzipSync(got.body);
    return new Response(squeeze ? got.zipped : got.body, { headers: out });
  }
  // The slow hop is the one to the Pi, and it gzips its text: Bun decodes it here and the header it keeps is dropped
  // below, so the phone gets plain text.
  headers.set("accept-encoding", "gzip");
  let upstream: Response;
  try {
    upstream = await fetch(base + upstreamPath(url.pathname) + url.search, {
      method: req.method,
      headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : req.body,
      duplex: "half",
      redirect: "manual", // a form action answers 303 to the Pi's own path: it must reach the phone, rewritten
    } as RequestInit);
  } catch {
    return Response.json({ ok: false, error: UNREACHABLE }, { status: 502 });
  }
  const out = new Headers(upstream.headers);
  out.delete("content-encoding");
  out.delete("content-length");
  out.delete("transfer-encoding");
  const location = out.get("location");
  if (location) out.set("location", rewriteLocation(location));
  const type = out.get("content-type") ?? "";
  const rewrite = type.includes("text/html") ? rewriteHtml : type.includes("manifest") ? rewriteManifest : null;
  if (!rewrite) return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
  const text = rewrite(await upstream.text());
  if (type.includes("text/html")) warmBundle(base, text);
  return new Response(text, { status: upstream.status, statusText: upstream.statusText, headers: out });
}

/** The one socket the Pi serves: the level meter's push channel. Only this path is relayed, never an arbitrary one. */
export const METER_SOCKET = `${PREFIX}/meter/ws`;

/** Where the meter socket lives on the Pi, or null when this request is not for it. */
export function meterSocketUpstream(base: string, pathname: string): string | null {
  if (!base || pathname !== METER_SOCKET) return null;
  return `${base.replace(/^http/i, "ws")}${upstreamPath(pathname)}`;
}

/** The meter's socket, relayed as a raw pipe (`terminalSocket` carries it). "upgraded": it took over. */
export function handlePiSocket(req: Request, url: URL, srv: { upgrade(req: Request, opts: { data: WsData }): boolean }, token: string | null): Response | "upgraded" | null {
  const upstreamUrl = meterSocketUpstream(upstreamBase(), url.pathname);
  if (!upstreamUrl || req.headers.get("upgrade")?.toLowerCase() !== "websocket") return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  return srv.upgrade(req, { data: { n: "", upstreamUrl, pending: [] } }) ? "upgraded" : new Response("Upgrade failed.", { status: 400 });
}
