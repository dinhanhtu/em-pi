// A browser opening the terminal socket sends its page's Origin. Cookies ride along on a cross-site
// websocket, so without this check any page the signed-in user visits could attach to a pane and type.

import { publicBase } from "./pair-routes.ts";

/**
 * True when the websocket's Origin is this dashboard: the host it was reached at (the Android shell loads
 * the paired server's own pages, so it is the same origin), or the configured public address. Schemes are
 * ignored because a tunnel ends TLS before this server sees the request. No Origin means no browser.
 */
export function originAllowed(req: Request, url: URL, publicUrl: string = publicBase(req, url)): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  const mine = [req.headers.get("host"), req.headers.get("x-forwarded-host"), url.host];
  try {
    mine.push(new URL(publicUrl).host);
  } catch {
    // An unset or malformed public address adds nothing.
  }
  return mine.includes(host);
}
