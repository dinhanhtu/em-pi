// A throttle for wrong tokens. The shared token is the one secret a stranger can try to guess, so failed
// attempts are counted per client and the client is turned away once it has used its share.

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

export class AttemptLimiter {
  private readonly tries = new Map<string, { count: number; since: number }>();

  constructor(
    private readonly max = 8,
    private readonly windowMs = 10 * 60_000,
    private readonly now: () => number = Date.now,
    private readonly capacity = 10_000, // an attacker rotating addresses must not grow the map without bound
  ) {}

  /** Seconds until this client may try again; 0 when it may try now. */
  retryAfter(key: string): number {
    const t = this.tries.get(key);
    const left = t ? t.since + this.windowMs - this.now() : 0;
    return t && t.count >= this.max && left > 0 ? Math.ceil(left / 1000) : 0;
  }

  fail(key: string): void {
    const t = this.now();
    for (const [k, v] of this.tries) if (t - v.since >= this.windowMs) this.tries.delete(k);
    const cur = this.tries.get(key);
    if (cur) cur.count++;
    else {
      if (this.tries.size >= this.capacity) this.tries.delete(this.tries.keys().next().value!); // the oldest goes
      this.tries.set(key, { count: 1, since: t });
    }
  }

  reset(key: string): void {
    this.tries.delete(key);
  }
}

/** An IPv6 client can pick any address in its /64, so the /64 is the unit; IPv4-mapped addresses are IPv4. */
function normalize(ip: string): string {
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return mapped[1]!;
  if (!ip.includes(":")) return ip;
  const [head, tail = ""] = ip.split("::");
  const groups = head!.split(":").filter(Boolean);
  const rest = tail.split(":").filter(Boolean);
  const full = ip.includes("::") ? [...groups, ...Array(Math.max(0, 8 - groups.length - rest.length)).fill("0"), ...rest] : groups;
  return `${full.slice(0, 4).join(":").toLowerCase()}::/64`;
}

/**
 * Who the throttle counts. Forwarding headers are believed only when the connection itself comes from this
 * machine (the tunnel or tailscale proxy); on a direct connection a client could write any header it liked.
 */
export function clientKey(req: Request, peer: string | undefined): string {
  if (peer && !LOOPBACK.has(peer)) return normalize(peer);
  const forwarded = req.headers.get("cf-connecting-ip") ?? req.headers.get("x-forwarded-for")?.split(",").pop()?.trim();
  return normalize(forwarded || peer || "local");
}
