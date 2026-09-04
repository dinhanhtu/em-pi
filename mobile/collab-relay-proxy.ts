#!/usr/bin/env bun
// collab-relay-proxy.ts — transparent HTTP+WS reverse proxy fronting omp's
// closed-source `/collab` relay (my.omp.sh) under our own hostname.
//
// my.omp.sh is the production relay for omp's /collab feature and cannot be
// self-hosted (Go source/binaries not published — see `omp://collab.md`,
// "Self-hosting the relay"). It is E2E-encrypted and content-blind (the
// relay only ever sees room ids, connection counts, and ciphertext frame
// sizes), so a plain reverse proxy is safe. Pointing omp's `collab.relayUrl`
// at this proxy's public hostname (e.g. `wss://collab.ninosh.us`) makes
// /collab links — including the ones the em-pi mobile dashboard's "Connect"
// button triggers — read our own domain end to end (page load + websocket),
// transparently forwarded here to my.omp.sh.
//
// Usage:
//   bun run mobile/collab-relay-proxy.ts [--port 4791] [--host 127.0.0.1]

const UPSTREAM_HOST = "my.omp.sh";
const UPSTREAM_HTTP = `https://${UPSTREAM_HOST}`;
const UPSTREAM_WS = `wss://${UPSTREAM_HOST}`;

function parseArgs(argv: string[]): { port: number; host: string } {
  let port = 4791;
  let host = "127.0.0.1";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--port") port = Number(argv[++i]);
    else if (argv[i] === "--host") host = argv[++i]!;
  }
  return { port, host };
}

const { port, host } = parseArgs(Bun.argv.slice(2));

// Headers that must not cross the proxy boundary verbatim — either they
// describe this hop specifically (host, connection/upgrade) or they'd
// mismatch the body fetch() already decoded/reframed for us.
const STRIP_REQUEST = new Set(["connection", "keep-alive", "upgrade", "host"]);
const STRIP_RESPONSE = new Set([
  "connection",
  "keep-alive",
  "content-encoding",
  "content-length",
  "transfer-encoding",
]);

function copyHeaders(src: Headers, strip: Set<string>): Headers {
  const out = new Headers();
  for (const [key, value] of src) {
    if (!strip.has(key.toLowerCase())) out.set(key, value);
  }
  return out;
}

type WsData = { upstreamUrl: string; upstream?: WebSocket; pending: (string | Buffer)[] };

// 1005/1006 (and other reserved codes) are synthetic — WebSocket
// implementations report them locally for abnormal closes but reject
// them if re-sent on the wire. Only forward codes that are legal to send.
function safeClose(target: { close(code?: number, reason?: string): void }, code: number, reason: string) {
  const forwardable = code >= 1000 && code <= 4999 && code !== 1004 && code !== 1005 && code !== 1006;
  if (forwardable) target.close(code, reason);
  else target.close();
}

Bun.serve<WsData>({
  port,
  hostname: host,
  async fetch(req, srv) {
    const url = new URL(req.url);

    // WebSocket room connections (/r/<roomId>) — proxied as a raw duplex pipe.
    if (req.headers.get("upgrade")?.toLowerCase() === "websocket") {
      const upstreamUrl = `${UPSTREAM_WS}${url.pathname}${url.search}`;
      const ok = srv.upgrade(req, { data: { upstreamUrl, pending: [] } });
      return ok ? undefined : new Response("Upgrade failed", { status: 400 });
    }

    // Everything else (static web client, /s share blobs, /healthz) — plain reverse proxy.
    const upstreamUrl = `${UPSTREAM_HTTP}${url.pathname}${url.search}`;
    const hasBody = req.method !== "GET" && req.method !== "HEAD";
    const headers = copyHeaders(req.headers, STRIP_REQUEST);
    headers.set("host", UPSTREAM_HOST);
    const requestInit: RequestInit = { method: req.method, headers, body: hasBody ? req.body : undefined };
    // Required by fetch() when streaming a request body via ReadableStream.
    if (hasBody) requestInit.duplex = "half";
    try {
      const upstream = await fetch(upstreamUrl, requestInit);
      return new Response(upstream.body, {
        status: upstream.status,
        headers: copyHeaders(upstream.headers, STRIP_RESPONSE),
      });
    } catch (err) {
      return new Response(`upstream fetch failed: ${(err as Error).message}`, { status: 502 });
    }
  },
  websocket: {
    open(ws) {
      const data = ws.data;
      const upstream = new WebSocket(data.upstreamUrl);
      upstream.binaryType = "arraybuffer";
      data.upstream = upstream;

      upstream.addEventListener("open", () => {
        for (const msg of data.pending.splice(0)) upstream.send(msg);
      });
      upstream.addEventListener("message", (ev) => {
        ws.send(ev.data);
      });
      upstream.addEventListener("close", (ev) => safeClose(ws, ev.code, ev.reason));
      upstream.addEventListener("error", () => ws.close(1011, "upstream relay error"));
    },
    message(ws, message) {
      const { upstream, pending } = ws.data;
      if (upstream && upstream.readyState === WebSocket.OPEN) upstream.send(message);
      else pending.push(message);
    },
    close(ws, code, reason) {
      if (ws.data.upstream) safeClose(ws.data.upstream, code, reason);
    },
  },
});

console.log(`collab relay proxy listening on http://${host}:${port} → ${UPSTREAM_HTTP} / ${UPSTREAM_WS}`);
