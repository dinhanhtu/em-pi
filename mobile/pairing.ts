// One-time pairing codes: a QR carries a code, never the token. A code works once and only for a short while.

import { randomBytes } from "node:crypto";

export const PAIR_TTL_MS = 120_000;
const MAX_OUTSTANDING = 20;

export class PairingCodes {
  private codes = new Map<string, number>(); // code -> expiry

  constructor(private readonly ttlMs = PAIR_TTL_MS, private readonly now: () => number = Date.now) {}

  private prune(): void {
    const t = this.now();
    for (const [code, expires] of this.codes) if (expires <= t) this.codes.delete(code);
  }

  create(): { code: string; expiresIn: number } {
    this.prune();
    while (this.codes.size >= MAX_OUTSTANDING) this.codes.delete(this.codes.keys().next().value!); // the oldest goes
    const code = randomBytes(16).toString("base64url");
    this.codes.set(code, this.now() + this.ttlMs);
    return { code, expiresIn: Math.round(this.ttlMs / 1000) };
  }

  /** True once per code, while it is fresh. */
  consume(code: string): boolean {
    const expires = this.codes.get(code);
    this.codes.delete(code);
    return expires !== undefined && expires > this.now();
  }
}
