// The Pi panel's fast path. The proxy under /pi/ crosses this app's host, and when that host is far from the Pi
// (an office PC, a home Pi) every request pays two internet hops. A phone on the Pi's own Wi-Fi with Tailscale can
// reach the Pi's tailnet name itself, so the panel frames that name when it answers and keeps the proxy as the way
// in from anywhere else.

/** How long a probe waits: a phone that can reach the Pi answers in tens of milliseconds, and the wait is paid on
 * every open of the panel away from it. */
const PROBE_MS = 2000;
/** A verdict is reused this long, so a reload or a notice that re-asks every few seconds does not re-pay the wait. */
const VERDICT_MS = 15_000;

let configured: string | null | undefined;
let verdict: { origin: string; ok: boolean; at: number } | null = null;

/** The Pi's own address as the dashboard's host knows it (`EM_PI_DIRECT_URL`), or `null` when it has none. An answer
 * that fails to arrive is not remembered: the host may only be restarting. */
async function directOrigin(): Promise<string | null> {
  if (configured !== undefined) return configured;
  try {
    const res = await fetch("/pi/_direct");
    if (!res.ok) return null;
    const body: unknown = await res.json();
    const url = body && typeof body === "object" && "url" in body ? body.url : null;
    configured = typeof url === "string" && /^https:\/\//.test(url) ? url.replace(/\/+$/, "") : null;
    return configured;
  } catch {
    return null;
  }
}

/** Whether this phone reaches `origin` right now. `no-cors` hands back an opaque answer, which is all that is
 * needed: any reply at all means the Pi is on the phone's path, a refused or timed-out connection means it is not. */
async function reaches(origin: string): Promise<boolean> {
  try {
    await fetch(`${origin}/health`, { mode: "no-cors", signal: AbortSignal.timeout(PROBE_MS) });
    return true;
  } catch {
    return false;
  }
}

/** The Pi's own address when the phone reaches it, else `null` (the proxy is the way). `fresh` skips the remembered
 * verdict: the heartbeat of a frame that stands on the direct path has to see it die. */
export async function pickDirect(fresh = false, now = Date.now()): Promise<string | null> {
  const origin = await directOrigin();
  if (!origin) return null;
  if (!fresh && verdict && verdict.origin === origin && now - verdict.at < VERDICT_MS) return verdict.ok ? origin : null;
  const ok = await reaches(origin);
  verdict = { origin, ok, at: Date.now() };
  return ok ? origin : null;
}

/** The address of a panel page (`/pi/library?x`, as the proxy names it) on the Pi's own origin. */
export function directSrc(origin: string, page: string): string {
  const rest = page.replace(/^\/pi(?=\/|$)/, "");
  return origin + (rest === "" ? "/" : rest);
}
