// Token auth shared by every route. Write routes fail closed: with no token
// configured, anyone who can reach the port could type into an agent session.

import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { devices, type Device } from "./devices.ts";

export const CONFIG_DIR = process.env.EM_PI_CONFIG_DIR ?? join(homedir(), ".config", "em-pi");

// File fallback exists because omp (which posts finish events) does not
// inherit the dashboard service's environment.
export function loadToken(env: Record<string, string | undefined> = process.env, dir = CONFIG_DIR): string | null {
  const fromEnv = env.MOBILE_DASHBOARD_TOKEN?.trim();
  if (fromEnv) return fromEnv;
  try {
    return readFileSync(join(dir, "mobile-token"), "utf8").trim() || null;
  } catch {
    return null;
  }
}

/** The one place the shared token is compared. Digests have a fixed length, so neither the contents nor the length of the token leaks through timing. */
export function matchesMaster(given: string, token: string): boolean {
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(given), digest(token));
}

/** The Bearer header's value, empty when there is none. */
export const bearerOf = (req: Request): string => req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";

/** What the request presents as its token: a Bearer header, then the cookie. */
function presented(req: Request): string[] {
  const cookie = (req.headers.get("cookie") ?? "").split(";").map((c) => c.trim()).find((c) => c.startsWith("dash_token="));
  return [bearerOf(req), cookie?.slice("dash_token=".length) ?? ""].filter(Boolean);
}

/** The paired device this request signs in as; null for the shared token or no sign-in. */
export function authedDevice(req: Request): Device | null {
  for (const t of presented(req)) {
    const device = devices().verify(t);
    if (device) return device;
  }
  return null;
}

/**
 * The shared token as a Bearer header (scripts and agents), or the token of a paired device that has not been
 * revoked (the browser cookie). The cookie never holds the shared token: signing in swaps it for a device token.
 * With no token configured only a direct request (see isDirect) passes: the tunnel and proxies reach us from
 * loopback too, so "the peer is local" says nothing about who is asking.
 */
export function isAuthed(req: Request, token: string | null): boolean {
  if (!token) return isDirect(req);
  const bearer = bearerOf(req);
  return (bearer !== "" && matchesMaster(bearer, token)) || authedDevice(req) !== null;
}

const deny = (status: number, error: string) => Response.json({ ok: false, error }, { status });

/** Null means the caller may proceed; otherwise return the response as-is. */
export function requireWrite(req: Request, token: string | null): Response | null {
  if (!token) return deny(403, "No access token configured; write actions are disabled.");
  if (!isAuthed(req, token)) return deny(401, "unauthorized");
  return null;
}

const LOOPBACK_HOST = /^(localhost|127(\.\d{1,3}){3}|\[?::1\]?)$/i;

/** Why the server must not start, or null. Without a token every direct request is trusted, so only a loopback bind is safe. */
export function bindRefusal(host: string, token: string | null): string | null {
  if (token || LOOPBACK_HOST.test(host)) return null;
  return `Refusing to listen on ${host} without an access token: set MOBILE_DASHBOARD_TOKEN or put one in ${join(CONFIG_DIR, "mobile-token")} (openssl rand -hex 24).`;
}

/** A request that reached us through a proxy or tunnel carries one of these. */
export function isDirect(req: Request): boolean {
  return !req.headers.has("cf-connecting-ip") && !req.headers.has("x-forwarded-for");
}
