// Login page and static file serving.

import { join, normalize, sep } from "node:path";

const PUBLIC_DIR = join(import.meta.dir, "public");

export function loginPage(error?: string): Response {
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

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".css": "text/css; charset=utf-8",
};

export async function serveStatic(pathname: string): Promise<Response> {
  const rel = pathname === "/" ? "/index.html" : pathname;
  const filePath = normalize(join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR + sep) && filePath !== PUBLIC_DIR) {
    return new Response("Forbidden", { status: 403 });
  }
  const file = Bun.file(filePath);
  if (!(await file.exists())) return new Response("Not found", { status: 404 });
  const ext = filePath.slice(filePath.lastIndexOf("."));
  const headers: Record<string, string> = { "content-type": MIME[ext] ?? "application/octet-stream" };
  // The service worker must never be served stale, or push handling cannot be updated.
  if (rel === "/sw.js") headers["cache-control"] = "no-cache";
  return new Response(file, { headers });
}
