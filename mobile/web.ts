// Login page and static file serving.

import { join, normalize, sep } from "node:path";

// The React app is built into web/dist (`bun run build:mobile`).
const PUBLIC_DIR = join(import.meta.dir, "web", "dist");

export function loginPage(error?: string, status = 401): Response {
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<title>em-pi dashboard — sign in</title>
<style>body{font:16px system-ui,sans-serif;background:#0b050e radial-gradient(90% 70% at 90% 105%,#ee28f238,transparent 65%),radial-gradient(60% 50% at 0 0,#9a29e024,transparent 70%);color:#f6eff7;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}
form{background:#1e0f24d9;border:1px solid #ffffff1f;padding:24px;border-radius:20px;width:min(320px,90vw)}
h2{font:400 30px Georgia,serif;margin:0 0 12px}
input{width:100%;padding:12px 16px;margin:8px 0 16px;border-radius:999px;border:1px solid #ffffff1f;background:#ffffff0f;color:#f6eff7;font-size:16px;box-sizing:border-box}
button{width:100%;min-height:44px;padding:12px;border-radius:999px;border:0;background:#ca23eb;color:#fdfbfe;font-size:16px;box-shadow:0 0 18px #ca23eb66}
p.err{color:#ff6568}</style></head><body>
<form method="GET" action="/login">
<h2>em-pi dashboard</h2>
${error ? `<p class="err">${error}</p>` : ""}
<input type="password" name="token" placeholder="Access token" autofocus required>
<button type="submit">Sign in</button>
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
  // The service worker must never be served stale, or push handling cannot be updated.
  if (rel === "/sw.js") headers["cache-control"] = "no-cache";
  return new Response(file, { headers });
}
