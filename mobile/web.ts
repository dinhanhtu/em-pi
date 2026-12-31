// Login page and static file serving.

import { join, normalize, sep } from "node:path";
import { accessConfig } from "./access-login.ts";

// The React app is built into web/dist (`bun run build:mobile`).
const PUBLIC_DIR = join(import.meta.dir, "web", "dist");

export function loginPage(error?: string, status = 401, showAccess = accessConfig() !== null): Response {
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light">
<title>em-pi dashboard — sign in</title>
<style>@font-face{font-family:"Mona Sans";src:url(/fonts/mona-sans-latin.woff2) format("woff2");font-weight:200 900}:root{color-scheme:dark light;--bg:#090d12;--card:rgba(20,27,36,.58);--border:rgba(255,255,255,.14);--text:#edf1f5;--input:rgba(9,13,18,.55);--grad:radial-gradient(78% 58% at 10% 8%,rgba(175,212,114,.13),transparent 62%),radial-gradient(66% 52% at 90% 14%,rgba(120,205,208,.15),transparent 58%),radial-gradient(80% 60% at 22% 92%,rgba(151,172,200,.17),transparent 64%),linear-gradient(155deg,#090e14 0%,#0f1722 46%,#0c121b 100%)}@media(prefers-color-scheme:light){:root{--bg:#eaf0f2;--card:rgba(255,255,255,.58);--border:rgba(15,23,42,.12);--text:#12171e;--input:rgba(255,255,255,.68);--grad:radial-gradient(76% 56% at 10% 8%,rgba(181,222,204,.50),transparent 60%),radial-gradient(66% 54% at 90% 12%,rgba(188,228,229,.55),transparent 58%),radial-gradient(76% 56% at 20% 90%,rgba(151,172,200,.28),transparent 62%),linear-gradient(155deg,#ebf4f1 0%,#e7eef6 48%,#eeeef7 100%)}}body{font:16px "Mona Sans",system-ui,sans-serif;background-color:var(--bg);background-image:var(--grad);color:var(--text);display:flex;min-height:100dvh;align-items:center;justify-content:center;margin:0}
form{background:var(--card);border:1px solid var(--border);-webkit-backdrop-filter:blur(18px) saturate(1.4);backdrop-filter:blur(18px) saturate(1.4);box-shadow:0 12px 32px rgba(0,0,0,.3);padding:24px;border-radius:20px;width:min(320px,90vw)}
h2{font:600 24px "Mona Sans",system-ui,sans-serif;margin:0 0 12px}
input{font-family:inherit;width:100%;padding:12px 16px;margin:8px 0 16px;border-radius:999px;border:1px solid var(--border);background:var(--input);color:var(--text);font-size:16px;box-sizing:border-box}
button,a.alt{display:flex;align-items:center;justify-content:center;font-family:inherit;width:100%;min-height:44px;padding:12px;border-radius:999px;box-sizing:border-box;font-weight:600;font-size:16px;cursor:pointer;text-decoration:none}
button{border:0;background:linear-gradient(135deg,#afd472,#62c6bf);color:#0d1a0a}
a.alt{margin-top:10px;border:1px solid var(--border);background:transparent;color:var(--text);font-size:14px}
p.err{color:light-dark(#a62c37,#e2625e)}</style></head><body>
<form method="POST" action="/login">
<h2>em-pi dashboard</h2>
${error ? `<p class="err">${error}</p>` : ""}
<input type="password" name="token" placeholder="Access token" autofocus required>
<button type="submit">Sign in</button>
${showAccess ? `<a class="alt" href="/access-login">Sign in with Cloudflare Access</a>` : ""}
</form></body></html>`;
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8" } });
}

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".css": "text/css; charset=utf-8",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};

export async function serveStatic(pathname: string): Promise<Response> {
  const rel = pathname === "/" ? "/index.html" : pathname;
  const filePath = normalize(join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR + sep) && filePath !== PUBLIC_DIR) {
    return new Response("Forbidden", { status: 403 });
  }
  let file = Bun.file(filePath);
  if (!(await file.exists())) {
    // Unknown paths without an extension belong to the SPA; missing assets stay 404.
    if (/\.[a-z0-9]+$/i.test(rel)) return new Response("Not found", { status: 404 });
    file = Bun.file(join(PUBLIC_DIR, "index.html"));
    if (!(await file.exists())) return new Response("UI not built: run `bun run build:mobile`.", { status: 503 });
  }
  const ext = file.name?.slice(file.name.lastIndexOf(".")) ?? "";
  const headers: Record<string, string> = { "content-type": MIME[ext] ?? "application/octet-stream" };
  // The service worker must never be served stale, or push handling cannot be updated; the page names its bundles by
  // hash, so it is revalidated too, or an update stays hidden behind a copy the browser kept.
  if (rel === "/sw.js" || ext === ".html") headers["cache-control"] = "no-cache";
  return new Response(file, { headers });
}
