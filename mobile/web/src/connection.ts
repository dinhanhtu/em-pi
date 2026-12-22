// Which of the server's addresses this page was opened on, so Devices can say whether the phone is on the tailnet
// (the path the Android app tries first) or went out through the public tunnel.

export type Route = "tailnet" | "public" | "local" | "pc" | "other";

export interface Connection {
  route: Route;
  host: string;
  label: string;
  /** What to try when the route is not the nearest one; null when there is nothing to suggest. */
  hint: string | null;
}

const TAILNET_IP = /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}$/;
const PRIVATE_IP = /^(10\.\d{1,3}|192\.168|172\.(1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}$/;

/** `publicHost` and `tailnetHost` are what `/api/public-url` reports (hostnames only); either may be unknown. */
export function connection(host: string, publicHost: string | null, tailnetHost: string | null): Connection {
  const h = host.toLowerCase();
  const done = (route: Route, label: string, hint: string | null = null): Connection => ({ route, host: h, label, hint });
  if (h === "localhost" || h === "::1" || h.startsWith("127.")) return done("pc", "This PC");
  if (h.endsWith(".ts.net") || TAILNET_IP.test(h) || h === tailnetHost) return done("tailnet", "Tailscale");
  if (h === publicHost) {
    return done("public", "Public tunnel", tailnetHost ? `The app tries ${tailnetHost} first when it opens. This page did not reach it: Tailscale may be off on the phone, or the app has not learned it yet (close and reopen the app once).` : null);
  }
  if (PRIVATE_IP.test(h)) return done("local", "Local network");
  return done("other", "Another address");
}
