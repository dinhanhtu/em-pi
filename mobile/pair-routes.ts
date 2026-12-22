// Pairing a device by QR: a signed-in device (or the desktop CLI) asks for a code, the new device opens
// /pair?code=… (scanned from the QR), the code is spent and the device gets a token of its own as a cookie.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { accessConfig, accessEmail } from "./access-login.ts";
import { CONFIG_DIR, authedDevice, isAuthed, requireWrite } from "./auth.ts";
import { devices } from "./devices.ts";
import { PairingCodes } from "./pairing.ts";
import { tailnetUrl } from "./tailnet-url.ts";
import { loginPage } from "./web.ts";

const codes = new PairingCodes();
const YEAR_S = 365 * 24 * 3600;
const json = (status: number, body: unknown): Response => Response.json(body, { status });

/** Where a phone reaches this server: EM_PI_PUBLIC_URL, else ~/.config/em-pi/public-url, else the address this request came to. */
export function publicBase(req: Request, url: URL, dir = CONFIG_DIR): string {
  const configured = process.env.EM_PI_PUBLIC_URL?.trim() || (existsSync(join(dir, "public-url")) ? readFileSync(join(dir, "public-url"), "utf8").trim() : "");
  if (configured) return configured.replace(/\/+$/, "");
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${proto}://${req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host}`;
}

/** The cookie that signs a browser in as one device; Secure whenever the request came in over https (behind the tunnel too). */
export function sessionCookie(deviceToken: string, req: Request, url: URL, maxAgeS: number): string {
  const secure = (req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "")) === "https" ? "; Secure" : "";
  return `dash_token=${deviceToken}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeS}${secure}`;
}

/** A readable name for a device that did not give one. */
export function deviceName(given: string | null, userAgent: string): string {
  const name = (given ?? "").replace(/[\u0000-\u001f]/g, "").trim().slice(0, 40);
  if (name) return name;
  if (/Android/i.test(userAgent)) return "Android";
  if (/iPhone|iPad/i.test(userAgent)) return "iPhone";
  return "Browser";
}

export async function handlePairing(req: Request, url: URL, token: string | null, configDir = CONFIG_DIR): Promise<Response | null> {
  const path = url.pathname;

  if (path === "/pair" && req.method === "GET") {
    const code = url.searchParams.get("code") ?? "";
    if (!token || !codes.consume(code)) return loginPage("This pairing code has expired or was already used. Make a new QR code.", 410);
    const { token: own } = devices().add(deviceName(url.searchParams.get("name"), req.headers.get("user-agent") ?? ""));
    return new Response(null, { status: 302, headers: { location: "/", "set-cookie": sessionCookie(own, req, url, YEAR_S) } });
  }

  // Cloudflare Access has already asked for the owner's email PIN by the time a request reaches this path.
  if (path === "/access-login" && req.method === "GET") {
    const config = accessConfig(configDir);
    if (!config) return json(404, { ok: false, error: "not found" });
    if (!(await accessEmail(req, config))) return loginPage("Cloudflare Access did not vouch for this request.", 403);
    const { token: own } = devices().add(deviceName(url.searchParams.get("name"), req.headers.get("user-agent") ?? ""));
    return new Response(null, { status: 302, headers: { location: "/", "set-cookie": sessionCookie(own, req, url, YEAR_S) } });
  }

  if (path === "/api/pair" && req.method === "POST") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    const { code, expiresIn } = codes.create();
    return json(200, { ok: true, url: `${publicBase(req, url, configDir)}/pair?code=${code}`, expiresIn });
  }

  // A page on plain HTTP cannot take push, so it asks for the secure address to send the person to.
  if (path === "/api/public-url" && req.method === "GET") {
    if (!isAuthed(req, token)) return json(401, { ok: false, error: "unauthorized" });
    return json(200, { ok: true, url: publicBase(req, url, configDir), tailnet: await tailnetUrl(configDir) });
  }

  if (path === "/api/devices" && req.method === "GET") {
    if (!isAuthed(req, token)) return json(401, { ok: false, error: "unauthorized" });
    const mine = authedDevice(req)?.id;
    return json(200, { ok: true, devices: devices().list().map((d) => ({ ...d, current: d.id === mine })) });
  }

  // The whole list at once: the stale pairings of old browsers were revoked one confirmed tap at a time.
  if (path === "/api/devices" && req.method === "DELETE") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    return json(200, { ok: true, revoked: devices().revokeOthers(authedDevice(req)?.id) });
  }

  const one = path.match(/^\/api\/devices\/([0-9a-f]+)$/);
  if (one && req.method === "DELETE") {
    const denied = requireWrite(req, token);
    if (denied) return denied;
    return devices().revoke(one[1]!) ? json(200, { ok: true }) : json(404, { ok: false, error: "No such device." });
  }
  return null;
}
