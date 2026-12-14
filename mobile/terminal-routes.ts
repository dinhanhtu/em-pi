// HTTP, websocket and SSH routes for pane terminals. ttyd listens on loopback only; everything
// reaches it through here, behind the same token as the rest of the dashboard.
// POST /api/panes/:id/termkey {key|text|line} sends a key a phone keyboard lacks, or a command line to a shell prompt (term-keys.ts).

import type { Server, ServerWebSocket } from "bun";
import { hostname, userInfo } from "node:os";
import { PANE_ID_RE, launchHost } from "./agents.ts";
import { requireWrite } from "./auth.ts";
import { sshInfo, Terminals, termPath, type Launcher } from "./terminal.ts";
import { termKey } from "./term-keys.ts";
import { tmuxStatus } from "./tmux-check.ts";
import { backend, listPanes, sendKey, sendLiteralLine, sendText } from "./panes.ts";

const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });
const ttydBin = (): string => process.env.TTYD_BIN ?? "ttyd";

const launch: Launcher = (args) => Bun.spawn(args, { stdout: "ignore", stderr: "ignore", stdin: "ignore" });

async function freePort(): Promise<number> {
  const probe = Bun.listen({ hostname: "127.0.0.1", port: 0, socket: { data() {} } });
  const port = probe.port;
  probe.stop(true);
  return port;
}

async function ready(port: number, path: string): Promise<void> {
  for (let i = 0; i < 30; i++) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}${path}/`)).ok) return;
    } catch {
      // Not listening yet.
    }
    await Bun.sleep(100);
  }
  throw new Error("The terminal did not start (is ttyd installed?).");
}

export const terminals = new Terminals({ launch, ready, freePort, ttyd: ttydBin() });
process.on("exit", () => terminals.closeAll());
for (const sig of ["SIGINT", "SIGTERM"] as const) {
  process.on(sig, () => {
    terminals.closeAll();
    process.exit(0);
  });
}

let hostCache: { at: number; host: string } | null = null;

/** Where an SSH client reaches this machine: MOBILE_SSH_HOST, else its Tailscale address (the name needs MagicDNS), else its hostname. */
async function sshHost(): Promise<string> {
  if (process.env.MOBILE_SSH_HOST) return process.env.MOBILE_SSH_HOST;
  if (hostCache && Date.now() - hostCache.at < 60_000) return hostCache.host;
  let host = hostname();
  try {
    const out = await Bun.$`tailscale status --json`.nothrow().quiet();
    const self = (JSON.parse(out.stdout.toString("utf8")) as { Self?: { DNSName?: string; TailscaleIPs?: string[] } }).Self;
    const found = self?.TailscaleIPs?.find((ip) => !ip.includes(":")) ?? self?.DNSName?.replace(/\.$/, "");
    if (out.exitCode === 0 && found) host = found;
  } catch {
    // No Tailscale: the plain hostname is the best guess.
  }
  hostCache = { at: Date.now(), host };
  return host;
}

type WsData = { n: string; upstreamUrl: string; upstream?: WebSocket; pending: (string | Buffer)[] };

const STRIP_REQUEST = new Set(["connection", "keep-alive", "upgrade", "host", "cookie", "authorization", "accept-encoding"]);
const STRIP_RESPONSE = new Set(["connection", "keep-alive", "content-encoding", "content-length", "transfer-encoding"]);
const copy = (src: Headers, strip: Set<string>): Headers => {
  const out = new Headers();
  for (const [k, v] of src) if (!strip.has(k.toLowerCase())) out.set(k, v);
  return out;
};

/** `Response`: answer it. "upgraded": the websocket took over. null: not a terminal route. */
export async function handleTerminal(req: Request, url: URL, srv: Server<WsData>, token: string | null): Promise<Response | "upgraded" | null> {
  const api = url.pathname.match(/^\/api\/panes\/([^/]+)\/(terminal|ssh|termkey)$/);
  const proxied = url.pathname.match(/^\/term\/(\d+)(\/.*)?$/);
  if (!api && !proxied) return null;
  if (process.env.MOBILE_TERMINAL === "off") return fail(403, "Terminals are disabled (MOBILE_TERMINAL=off).");
  const denied = requireWrite(req, token);
  if (denied) return denied;
  // A terminal is a second client attached to the pane's tmux session; with no tmux there is no session to attach to.
  // Typing a line or a key is not: a pane in this process takes those directly, so the shell composer keeps working,
  // and so does a rex block, typed through the rex CLI.
  const tmux = tmuxStatus();
  const paneId = api ? decodeURIComponent(api[1]!) : "";
  const isRexPane = paneId.startsWith("rx:");
  const typing = api?.[2] === "termkey" && (backend() === "pty" || isRexPane);
  if (!tmux.available && !typing) return fail(503, tmux.hint);

  if (api) {
    const wantPost = api[2] !== "ssh";
    if ((req.method === "POST") !== wantPost || (!wantPost && req.method !== "GET")) return fail(405, "Method not allowed.");
    if (!PANE_ID_RE.test(paneId)) return fail(400, "Bad pane id.");
    const pane = (await listPanes()).find((p) => p.paneId === paneId);
    if (!pane) return fail(404, "Pane not found.");
    if (isRexPane && api[2] !== "termkey") return fail(400, "The browser terminal opens tmux panes; this is a rex block.");
    if (api[2] === "termkey") {
      const k = termKey((await req.json().catch(() => null)) as { key?: unknown; text?: unknown; line?: unknown } | null);
      if (!k) return fail(400, "That key is not offered.");
      if ("line" in k) {
        // Typed at a prompt only: into an editor or any other program it would be keystrokes, not a command.
        if (launchHost(pane.command) !== "shell") return fail(409, "This pane is not at a shell prompt.");
        await sendLiteralLine(paneId, k.line);
      } else await ("named" in k ? sendKey(paneId, k.named) : sendText(paneId, k.literal));
      return Response.json({ ok: true });
    }
    if (!wantPost) return Response.json({ ok: true, ...sshInfo(pane, { host: await sshHost(), user: userInfo().username, port: Number(process.env.MOBILE_SSH_PORT) || 22, tmuxTmpdir: process.env.TMUX_TMPDIR }) });
    try {
      await terminals.open(pane);
      return Response.json({ ok: true, url: `${termPath(pane.paneId)}/` });
    } catch (err) {
      return fail(502, (err as Error).message);
    }
  }

  const term = terminals.get(proxied![1]!);
  if (!term) return fail(404, "No terminal is open for this pane.");
  term.lastSeen = Date.now();
  const suffix = `${url.pathname}${url.search}`;
  if (req.headers.get("upgrade")?.toLowerCase() === "websocket") {
    const ok = srv.upgrade(req, { data: { n: term.n, upstreamUrl: `ws://127.0.0.1:${term.port}${suffix}`, pending: [] } });
    return ok ? "upgraded" : fail(400, "Upgrade failed.");
  }
  const body = req.method === "GET" || req.method === "HEAD" ? undefined : req.body;
  try {
    const res = await fetch(`http://127.0.0.1:${term.port}${suffix}`, { method: req.method, headers: copy(req.headers, STRIP_REQUEST), body, ...(body ? { duplex: "half" } : {}) } as RequestInit);
    return new Response(res.body, { status: res.status, headers: copy(res.headers, STRIP_RESPONSE) });
  } catch (err) {
    return fail(502, `Terminal unreachable: ${(err as Error).message}`);
  }
}

const safeClose = (target: { close(code?: number, reason?: string): void }, code: number, reason: string) => {
  if (code >= 1000 && code <= 4999 && ![1004, 1005, 1006].includes(code)) target.close(code, reason);
  else target.close();
};

/** ttyd's websocket speaks the "tty" subprotocol; frames pass through untouched in both directions. */
export const terminalSocket = {
  open(ws: ServerWebSocket<WsData>) {
    const data = ws.data;
    const term = terminals.get(data.n);
    if (term) term.sockets++;
    const upstream = new WebSocket(data.upstreamUrl, ["tty"]);
    upstream.binaryType = "arraybuffer";
    data.upstream = upstream;
    upstream.addEventListener("open", () => {
      for (const m of data.pending.splice(0)) upstream.send(m);
    });
    upstream.addEventListener("message", (ev) => ws.send(ev.data as string | ArrayBuffer));
    upstream.addEventListener("close", (ev) => safeClose(ws, ev.code, ev.reason));
    upstream.addEventListener("error", () => ws.close(1011, "terminal error"));
  },
  message(ws: ServerWebSocket<WsData>, message: string | Buffer) {
    const term = terminals.get(ws.data.n);
    if (term) term.lastSeen = Date.now();
    const { upstream, pending } = ws.data;
    if (upstream && upstream.readyState === WebSocket.OPEN) upstream.send(message);
    else pending.push(message);
  },
  close(ws: ServerWebSocket<WsData>, code: number, reason: string) {
    const term = terminals.get(ws.data.n);
    if (term) {
      term.sockets = Math.max(0, term.sockets - 1);
      term.lastSeen = Date.now();
    }
    if (ws.data.upstream) safeClose(ws.data.upstream, code, reason);
  },
};

export type { WsData };
