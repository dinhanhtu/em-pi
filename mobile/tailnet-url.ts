// This dashboard's tailnet address (https, from `tailscale serve`). A phone on the same Wi-Fi reaches the PC over
// Tailscale's direct path there, so it never goes out to the public tunnel and back.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";

let listenPort = 4790;
let cached: { at: number; url: string | null } | null = null;
const CACHE_MS = 60_000;

/** The port this server listens on: the serve entry that proxies to it is ours. */
export function rememberPort(port: number): void {
  listenPort = port;
  cached = null;
}

/** The https origin of the `tailscale serve --json` entry on 443 that proxies to this server's port; null when none does. */
export function parseServe(raw: string, port: number): string | null {
  let web: Record<string, { Handlers?: Record<string, { Proxy?: string }> }>;
  try {
    web = (JSON.parse(raw) as { Web?: typeof web }).Web ?? {};
  } catch {
    return null;
  }
  for (const [hostPort, site] of Object.entries(web)) {
    const host = hostPort.endsWith(":443") ? hostPort.slice(0, -4) : null;
    const proxy = site.Handlers?.["/"]?.Proxy;
    if (host && proxy && new RegExp(`^http://(127\\.0\\.0\\.1|localhost):${port}/?$`).test(proxy)) return `https://${host}`;
  }
  return null;
}

async function detect(port: number): Promise<string | null> {
  try {
    const proc = Bun.spawn(["tailscale", "serve", "status", "--json"], { stdout: "pipe", stderr: "ignore", stdin: "ignore", timeout: 3000 });
    const out = await new Response(proc.stdout).text();
    return (await proc.exited) === 0 ? parseServe(out, port) : null;
  } catch {
    return null; // tailscale is not installed or not running: there is just no tailnet address
  }
}

/** EM_PI_TAILNET_URL, else ~/.config/em-pi/tailnet-url, else what `tailscale serve` says (kept for a minute). */
export async function tailnetUrl(dir = CONFIG_DIR): Promise<string | null> {
  const configured = process.env.EM_PI_TAILNET_URL?.trim() || (existsSync(join(dir, "tailnet-url")) ? readFileSync(join(dir, "tailnet-url"), "utf8").trim() : "");
  if (configured) return configured.replace(/\/+$/, "");
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.url;
  cached = { at: Date.now(), url: await detect(listenPort) };
  return cached.url;
}
