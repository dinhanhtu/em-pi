// Token auth shared by every route. Write routes fail closed: with no token
// configured, anyone who can reach the port could type into an agent session.

import { timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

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

function safeEq(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function isAuthed(req: Request, token: string | null): boolean {
  if (!token) return true;
  const bearer = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  if (bearer && safeEq(bearer, token)) return true;
  const cookie = (req.headers.get("cookie") ?? "").split(";").map((c) => c.trim());
  const match = cookie.find((c) => c.startsWith("dash_token="));
  return match !== undefined && safeEq(match.slice("dash_token=".length), token);
}

const deny = (status: number, error: string) => Response.json({ ok: false, error }, { status });

/** Null means the caller may proceed; otherwise return the response as-is. */
export function requireWrite(req: Request, token: string | null): Response | null {
  if (!token) return deny(403, "No access token configured; write actions are disabled.");
  if (!isAuthed(req, token)) return deny(401, "unauthorized");
  return null;
}

/** A request that reached us through a proxy or tunnel carries one of these. */
export function isDirect(req: Request): boolean {
  return !req.headers.has("cf-connecting-ip") && !req.headers.has("x-forwarded-for");
}
