// Paired devices. Each pairing mints its own token, so a lost phone is revoked alone instead of rotating the shared
// token. Only a hash of a token is stored: the file cannot be used to sign in.

import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";

export interface Device {
  id: string;
  name: string;
  createdAt: number;
  lastSeen: number;
}
interface Stored extends Device {
  hash: string;
}

const hashOf = (token: string): string => createHash("sha256").update(token).digest("hex");
const TOUCH_MS = 10 * 60_000; // lastSeen is rewritten at most this often, not on every request
const strip = ({ hash: _hash, ...device }: Stored): Device => device;

export class DeviceStore {
  private rows: Stored[] = [];
  private loaded = false;

  constructor(private readonly file = join(CONFIG_DIR, "devices.json"), private readonly now: () => number = Date.now) {}

  private load(): Stored[] {
    if (!this.loaded) {
      this.loaded = true;
      try {
        const parsed = JSON.parse(readFileSync(this.file, "utf8")) as Stored[];
        this.rows = Array.isArray(parsed) ? parsed : [];
      } catch {
        this.rows = [];
      }
    }
    return this.rows;
  }

  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.rows, null, 2), { mode: 0o600 });
    renameSync(tmp, this.file);
  }

  list(): Device[] {
    return this.load().map(strip);
  }

  /** The token is returned here and nowhere else. */
  add(name: string): { device: Device; token: string } {
    const token = `dev_${randomBytes(32).toString("base64url")}`;
    const now = this.now();
    const row: Stored = { id: randomBytes(6).toString("hex"), name, createdAt: now, lastSeen: now, hash: hashOf(token) };
    this.load().push(row);
    this.save();
    return { device: strip(row), token };
  }

  verify(token: string): Device | null {
    if (!token.startsWith("dev_")) return null;
    const hash = hashOf(token);
    const row = this.load().find((r) => r.hash === hash);
    if (!row) return null;
    const now = this.now();
    if (now - row.lastSeen > TOUCH_MS) {
      row.lastSeen = now;
      this.save();
    }
    return strip(row);
  }

  revoke(id: string): boolean {
    const rows = this.load();
    const at = rows.findIndex((r) => r.id === id);
    if (at < 0) return false;
    rows.splice(at, 1);
    this.save();
    return true;
  }

  /** Revokes every device but `keep` (none when the caller signed in with the shared token); returns how many were signed out. */
  revokeOthers(keep: string | undefined): number {
    const rows = this.load();
    const left = rows.filter((r) => r.id === keep);
    const gone = rows.length - left.length;
    if (gone === 0) return 0;
    this.rows = left;
    this.save();
    return gone;
  }

  get exists(): boolean {
    return existsSync(this.file);
  }
}

let shared: DeviceStore | null = null;
/** The store the server uses; created on first use so importing this reads nothing. */
export const devices = (): DeviceStore => (shared ??= new DeviceStore());
/** Swaps the shared store (tests, or a different config directory). */
export const useDevices = (store: DeviceStore | null): void => {
  shared = store;
};
