// /pcnode/* — the phone's way into the pcnode sidecar (~/Develop/pcnode): the
// PC's screen shot, volume, brightness, displays, mic and camera panel. The
// sidecar listens on loopback only and holds its own token; this proxy sits
// behind the dashboard login, injects that token as a bearer, and never hands
// it to the phone. With EM_PCNODE_URL unset the whole family is absent.
// Upstream redirects to absolute paths gain the /pcnode prefix so the panel
// stays inside the proxy.

import { requireWrite } from "./auth.ts";

const BASE_HEADERS: Record<string, true> = {
  host: true,
  connection: true,
  "keep-alive": true,
  upgrade: true,
  "content-length": true,
  "transfer-encoding": true,
  authorization: true,
  cookie: true,
  // Ask the sidecar for an unencoded body: Bun decodes the fetch response but
  // keeps its content-encoding header, and the dashboard then compresses the
  // decoded bytes again — a browser would brotli-decode plain HTML and hang.
  "accept-encoding": true,
};

function upstreamBase(): string {
  return (process.env.EM_PCNODE_URL ?? "").trim().replace(/\/+$/, "");
}

export async function handlePcnode(req: Request, url: URL, token: string | null): Promise<Response | null> {
  const base = upstreamBase();
  if (!base) return null;
  if (url.pathname !== "/pcnode" && !url.pathname.startsWith("/pcnode/")) return null;
  const denied = requireWrite(req, token);
  if (denied) return denied;
  if (url.pathname === "/pcnode") return Response.redirect(`${url.origin}/pcnode/`, 301);
  const sub = url.pathname.slice("/pcnode".length) || "/";
  const headers = new Headers();
  for (const [key, value] of req.headers) if (!BASE_HEADERS[key.toLowerCase()]) headers.set(key, value);
  const pcToken = process.env.EM_PCNODE_TOKEN?.trim();
  if (pcToken) headers.set("authorization", `Bearer ${pcToken}`);
  let upstream: Response;
  try {
    upstream = await fetch(base + sub + url.search, {
      method: req.method,
      headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : req.body,
      duplex: "half",
    } as RequestInit);
  } catch {
    return Response.json({ ok: false, error: "The PC sidecar is not running. Start pcnode and try again." }, { status: 502 });
  }
  const out = new Headers(upstream.headers);
  out.delete("content-encoding");
  out.delete("content-length");
  out.delete("transfer-encoding");
  const loc = out.get("location");
  if (loc?.startsWith("/")) out.set("location", "/pcnode" + loc);
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers: out });
}
