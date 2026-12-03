// Prints a QR code that pairs a phone with the running dashboard:
//   bun run mobile:pair [--port 4790]
// It asks the server (as the owner, with the access token) for a one-time code, so the QR carries that code and
// never the token. The URL in it comes from EM_PI_PUBLIC_URL or ~/.config/em-pi/public-url, else the server's address.

import { renderUnicodeCompact } from "uqr";
import { loadToken } from "./auth.ts";

const portArg = Bun.argv.indexOf("--port");
const port = portArg > 0 ? Number(Bun.argv[portArg + 1]) : Number(process.env.MOBILE_DASHBOARD_PORT ?? 4790);
const token = loadToken();
if (!token) {
  console.error("No access token configured (MOBILE_DASHBOARD_TOKEN or ~/.config/em-pi/mobile-token), so pairing is off.");
  process.exit(1);
}

let res: Response;
try {
  res = await fetch(`http://127.0.0.1:${port}/api/pair`, { method: "POST", headers: { authorization: `Bearer ${token}` } });
} catch {
  console.error(`The dashboard is not answering on 127.0.0.1:${port}. Start it (systemctl --user start em-pi-mobile) or pass --port.`);
  process.exit(1);
}
const body = (await res.json().catch(() => ({}))) as { url?: string; expiresIn?: number; error?: string };
if (!res.ok || !body.url) {
  console.error(`Could not make a pairing code: ${body.error ?? res.status}`);
  process.exit(1);
}

console.log(renderUnicodeCompact(body.url, { border: 2 }));
console.log(`\n${body.url}\n`);
console.log(`Scan it with the em-pi app or a phone camera. One use, expires in ${body.expiresIn} s.`);
if (/^https?:\/\/(localhost|127\.|\[::1\])/.test(body.url)) {
  console.log("Warning: that address only works on this machine. Put the address phones use in ~/.config/em-pi/public-url or EM_PI_PUBLIC_URL.");
}
