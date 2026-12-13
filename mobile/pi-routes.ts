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
// untouched — the poller's own fetch URL comes from `data-live`, which the rewrite already moved.
//
// With EM_PI_URL unset the whole family is absent and the panel says the Pi is not configured.

import { requireWrite } from "./auth.ts";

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
  // Ask the Pi for an unencoded body: Bun decodes the fetch response but keeps its content-encoding header, and the
  // dashboard then compresses the decoded bytes again — a browser would brotli-decode plain HTML and hang.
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

export function rewriteHtml(html: string): string {
  return html.replace(ABSOLUTE_ATTR, `$1$2${PREFIX}/`);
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

export async function handlePiDash(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const base = upstreamBase();
  if (!base) return null;
  if (!inPi(url.pathname)) return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  if (url.pathname === PREFIX) return Response.redirect(`${url.origin}${PREFIX}/`, 301);
  const headers = new Headers();
  for (const [key, value] of req.headers) if (!BASE_HEADERS[key.toLowerCase()]) headers.set(key, value);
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
  return new Response(rewrite(await upstream.text()), { status: upstream.status, statusText: upstream.statusText, headers: out });
}