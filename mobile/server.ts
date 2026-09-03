#!/usr/bin/env bun
// em-pi mobile dashboard — tmux inventory + omp /collab launcher.
//
// Lists tmux panes across every session, flags which ones are running `omp`,
// and lets you trigger that pane's own encrypted /collab share from a phone
// browser instead of alt-tabbing across panes on the host machine. It does
// not reimplement collab's transcript streaming or encryption — it only
// injects the slash command and surfaces the link omp already prints.
//
// Usage:
//   bun run mobile/server.ts [--port 4790] [--host 127.0.0.1]
//
// Security: set MOBILE_DASHBOARD_TOKEN before exposing this beyond
// localhost/Tailscale — anyone who can reach an unauthenticated instance can
// start a full-control /collab session (bash + write) in any listed pane.
// See mobile/README.md.

import { join, normalize, sep } from "node:path";
import { capturePane, listPanes } from "./tmux.ts";
import { captureTarget, extractCollabLink, resolveOmpTargets, sendCommand } from "./detect.ts";

const PUBLIC_DIR = join(import.meta.dir, "public");
const TOKEN = process.env.MOBILE_DASHBOARD_TOKEN?.trim() || null;

function parseArgs(argv: string[]): { port: number; host: string } {
  let port = 4790;
  let host = "127.0.0.1";
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--port" && argv[i + 1]) port = Number(argv[++i]);
    else if (arg === "--host" && argv[i + 1]) host = argv[++i]!;
  }
  return { port, host };
}

const { port, host } = parseArgs(Bun.argv.slice(2));

// ─── Change-detection cache (avoids double-capturing panes for a heuristic) ─

const lastHash = new Map<string, string>();
const lastChangedAt = new Map<string, number>();
const collabLinks = new Map<string, string>();

function hashText(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return h.toString(36);
}

async function paneSnapshot() {
  const panes = await listPanes();
  const targets = await resolveOmpTargets(panes);
  const now = Date.now();
  const out = [];
  for (const p of panes) {
    const target = targets.get(p.paneId);
    const captured = target ? await captureTarget(target, 20) : await capturePane(p.paneId, 20);
    const h = hashText(captured);
    if (lastHash.get(p.paneId) !== h) lastChangedAt.set(p.paneId, now);
    lastHash.set(p.paneId, h);
    // Deliberately not scanning captured output for a stray collab link
    // here: scrollback keeps showing an old link's text after /collab stop,
    // so an opportunistic scan would resurrect it. collabLinks is only ever
    // written by triggerCollab, which knows the current command's outcome.
    const preview = captured.split("\n").filter((l) => l.trim().length > 0).slice(-6).join("\n");
    out.push({
      paneId: p.paneId,
      target: p.target,
      session: p.session,
      windowName: p.windowName,
      command: p.command,
      cwd: p.cwd,
      focused: p.focused,
      isOmp: target !== undefined,
      nested: target?.kind === "nested",
      busy: now - (lastChangedAt.get(p.paneId) ?? now) < 4000,
      preview,
      collabLink: collabLinks.get(p.paneId) ?? null,
    });
  }
  return out;
}

// ─── Collab trigger ─────────────────────────────────────────────────────────

type CollabMode = "collab" | "collab-view" | "collab-stop";

async function triggerCollab(paneId: string, mode: CollabMode): Promise<{ ok: boolean; link?: string; error?: string }> {
  const panes = await listPanes();
  const pane = panes.find((p) => p.paneId === paneId);
  if (!pane) return { ok: false, error: "Pane no longer exists." };
  const targets = await resolveOmpTargets(panes);
  const target = targets.get(paneId);
  if (!target) {
    return {
      ok: false,
      error:
        pane.command === "nvim"
          ? "No omp process found in this pane's nvim terminals."
          : "This pane is not running omp.",
    };
  }

  const command = mode === "collab" ? "/collab" : mode === "collab-view" ? "/collab view" : "/collab stop";
  const sent = await sendCommand(target, command);
  if (!sent) return { ok: false, error: "Failed to deliver the command to this session." };

  if (mode === "collab-stop") {
    collabLinks.delete(paneId);
    return { ok: true };
  }

  // /collab (re-)prints the link synchronously once the command executes;
  // poll the target's own output for it rather than assuming a fixed delay.
  for (let attempt = 0; attempt < 15; attempt++) {
    await Bun.sleep(400);
    const captured = await captureTarget(target, 40);
    const link = extractCollabLink(captured);
    if (link) {
      collabLinks.set(paneId, link);
      return { ok: true, link };
    }
  }
  return { ok: false, error: "No link appeared within 6s — check the session manually." };
}

// ─── Auth ───────────────────────────────────────────────────────────────────

function isAuthed(req: Request): boolean {
  if (!TOKEN) return true;
  const auth = req.headers.get("authorization");
  if (auth === `Bearer ${TOKEN}`) return true;
  const cookie = req.headers.get("cookie") ?? "";
  return cookie.split(";").some((c) => c.trim() === `dash_token=${TOKEN}`);
}

function loginPage(error?: string): Response {
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<title>em-pi dashboard — sign in</title>
<style>body{font:16px system-ui;background:#111;color:#eee;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}
form{background:#1c1c1c;padding:24px;border-radius:12px;width:min(320px,90vw)}
input{width:100%;padding:12px;margin:8px 0 16px;border-radius:8px;border:1px solid #444;background:#111;color:#eee;font-size:16px;box-sizing:border-box}
button{width:100%;padding:12px;border-radius:8px;border:0;background:#4a9eff;color:#fff;font-size:16px}
p.err{color:#ff6b6b}</style></head><body>
<form method="GET" action="/login">
<h2>em-pi dashboard</h2>
${error ? `<p class="err">${error}</p>` : ""}
<input type="password" name="token" placeholder="Access token" autofocus required>
<button type="submit">Sign in</button>
</form></body></html>`;
  return new Response(html, { status: 401, headers: { "content-type": "text/html; charset=utf-8" } });
}

// ─── Static file serving ────────────────────────────────────────────────────

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".css": "text/css; charset=utf-8",
};

async function serveStatic(pathname: string): Promise<Response> {
  const rel = pathname === "/" ? "/index.html" : pathname;
  const filePath = normalize(join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR + sep) && filePath !== PUBLIC_DIR) {
    return new Response("Forbidden", { status: 403 });
  }
  const file = Bun.file(filePath);
  if (!(await file.exists())) return new Response("Not found", { status: 404 });
  const ext = filePath.slice(filePath.lastIndexOf("."));
  return new Response(file, { headers: { "content-type": MIME[ext] ?? "application/octet-stream" } });
}

// ─── Router ─────────────────────────────────────────────────────────────────

Bun.serve({
  port,
  hostname: host,
  async fetch(req) {
    const url = new URL(req.url);

    if (url.pathname === "/login") {
      const token = url.searchParams.get("token") ?? "";
      if (TOKEN && token === TOKEN) {
        return new Response(null, {
          status: 302,
          headers: {
            location: "/",
            "set-cookie": `dash_token=${TOKEN}; Path=/; HttpOnly; SameSite=Lax`,
          },
        });
      }
      return loginPage(TOKEN ? "Wrong token." : undefined);
    }

    if (url.pathname === "/" && !isAuthed(req)) return loginPage();

    if (url.pathname === "/api/panes") {
      if (!isAuthed(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
      return Response.json(await paneSnapshot());
    }

    const collabMatch = url.pathname.match(/^\/api\/panes\/([^/]+)\/(collab|collab-view|collab-stop)$/);
    if (collabMatch && req.method === "POST") {
      if (!isAuthed(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
      const paneId = decodeURIComponent(collabMatch[1]!);
      const mode = collabMatch[2] as CollabMode;
      return Response.json(await triggerCollab(paneId, mode));
    }

    return serveStatic(url.pathname);
  },
});

console.log(`em-pi mobile dashboard listening on http://${host}:${port}`);
if (!TOKEN) {
  console.warn(
    "MOBILE_DASHBOARD_TOKEN is not set — this dashboard is open to anyone who can reach this port. " +
      "Set it before exposing via Cloudflare Tunnel (see mobile/README.md).",
  );
}
