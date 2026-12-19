// Signing in with the shared token: POST /login {token} (a form post or JSON). The token is never read from a URL,
// where it would end up in history, proxy logs and Referer headers. A good token is swapped for a device token of
// its own, so the cookie in the browser can be revoked from the Devices list and is not the secret itself.

import { bearerOf, matchesMaster } from "./auth.ts";
import { devices } from "./devices.ts";
import { AttemptLimiter, clientKey } from "./login-limit.ts";
import { deviceName, sessionCookie } from "./pair-routes.ts";
import { loginPage } from "./web.ts";

const MONTH_S = 30 * 24 * 3600;
const MAX_BODY = 4096;
const shared = new AttemptLimiter();

function tooMany(seconds: number, page = true): Response {
  const message = `Too many wrong tokens. Try again in ${Math.ceil(seconds / 60)} min.`;
  const res = page ? loginPage(message, 429) : Response.json({ ok: false, error: message }, { status: 429 });
  res.headers.set("retry-after", String(seconds));
  return res;
}

async function tokenIn(req: Request): Promise<string> {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BODY) return "";
  try {
    if ((req.headers.get("content-type") ?? "").includes("json")) {
      const body = (await req.json()) as { token?: unknown };
      return typeof body.token === "string" ? body.token : "";
    }
    const value = (await req.formData()).get("token");
    return typeof value === "string" ? value : "";
  } catch {
    return "";
  }
}

export async function handleLogin(req: Request, url: URL, token: string | null, peer: string | undefined, limiter = shared): Promise<Response | null> {
  if (url.pathname !== "/login") return null;
  if (req.method === "GET" || req.method === "HEAD") return loginPage(undefined, 200);
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD, POST" } });

  const key = clientKey(req, peer);
  const wait = limiter.retryAfter(key);
  if (wait) return tooMany(wait);
  const given = await tokenIn(req);
  if (!token || !given || !matchesMaster(given, token)) {
    limiter.fail(key);
    const now = limiter.retryAfter(key);
    return now ? tooMany(now) : loginPage(token ? "Wrong token." : "No access token is configured on this server.");
  }
  limiter.reset(key);
  const { token: own } = devices().add(deviceName(null, req.headers.get("user-agent") ?? ""));
  return new Response(null, { status: 303, headers: { location: "/", "set-cookie": sessionCookie(own, req, url, MONTH_S) } });
}

/**
 * A wrong shared token sent as a Bearer header is the same guess as a wrong login, so it spends the same budget.
 * A device token that is stale (revoked) is not a guess at the shared token and is not counted.
 */
export function throttleGuesses(req: Request, token: string | null, peer: string | undefined, limiter = shared): Response | null {
  const bearer = bearerOf(req);
  if (!token || !bearer || bearer.startsWith("dev_") || matchesMaster(bearer, token)) return null;
  const key = clientKey(req, peer);
  const wait = limiter.retryAfter(key);
  if (wait) return tooMany(wait, false);
  limiter.fail(key);
  const now = limiter.retryAfter(key);
  return now ? tooMany(now, false) : null;
}
