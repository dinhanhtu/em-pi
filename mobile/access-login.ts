// Signing a device in through Cloudflare Access, for a phone with no other device to scan a pairing QR from: Access gates
// only /access-login (an email PIN to the owner) and adds a signed JWT to the request, which is checked here against the
// team's published keys. The header alone proves nothing: anyone can send one to a path Access does not cover.

import type { webcrypto } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";

export interface AccessConfig {
  team: string; // e.g. lucky-art-9424.cloudflareaccess.com
  aud: string; // the Access application's audience tag
  emails: string[];
}

type Jwk = webcrypto.JsonWebKey & { kid?: string };
type Keys = () => Promise<Jwk[]>;

const KEYS_TTL_MS = 3600_000;
const keyCache = new Map<string, { at: number; keys: Jwk[] }>();

/** ~/.config/em-pi/access.json, or null when the sign-in is not set up (the route then does not exist). */
export function accessConfig(dir = CONFIG_DIR): AccessConfig | null {
  const file = join(dir, "access.json");
  if (!existsSync(file)) return null;
  try {
    const c = JSON.parse(readFileSync(file, "utf8")) as Partial<AccessConfig>;
    const emails = Array.isArray(c.emails) ? c.emails.filter((e): e is string => typeof e === "string" && e.includes("@")) : [];
    return typeof c.team === "string" && /^[a-z0-9.-]+$/i.test(c.team) && typeof c.aud === "string" && c.aud && emails.length ? { team: c.team, aud: c.aud, emails } : null;
  } catch {
    return null;
  }
}

const fetchKeys = (team: string): Keys => async () => {
  const hit = keyCache.get(team);
  if (hit && Date.now() - hit.at < KEYS_TTL_MS) return hit.keys;
  const res = await fetch(`https://${team}/cdn-cgi/access/certs`, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`certs ${res.status}`);
  const keys = ((await res.json()) as { keys: Jwk[] }).keys;
  keyCache.set(team, { at: Date.now(), keys });
  return keys;
};

const b64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const parse = (s: string): Record<string, unknown> => JSON.parse(new TextDecoder().decode(b64(s)));

/** The owner's email when the request carries a valid Access JWT for this application, else null. */
export async function accessEmail(req: Request, config: AccessConfig, keys: Keys = fetchKeys(config.team), now = Date.now()): Promise<string | null> {
  const jwt = req.headers.get("cf-access-jwt-assertion") ?? "";
  const parts = jwt.split(".");
  if (parts.length !== 3) return null;
  try {
    const header = parse(parts[0]!);
    if (header.alg !== "RS256") return null;
    const jwk = (await keys()).find((k) => k.kid === header.kid);
    if (!jwk) return null;
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64(parts[2]!), new TextEncoder().encode(`${parts[0]}.${parts[1]}`)))) return null;
    const claims = parse(parts[1]!);
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    const email = typeof claims.email === "string" ? claims.email.toLowerCase() : "";
    if (claims.iss !== `https://${config.team}` || !aud.includes(config.aud)) return null;
    if (typeof claims.exp !== "number" || claims.exp * 1000 <= now) return null;
    return config.emails.some((e) => e.toLowerCase() === email) ? email : null;
  } catch {
    return null; // a malformed token or an unreachable key list is a refusal, not a server error
  }
}
