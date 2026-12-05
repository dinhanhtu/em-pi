// What omp said when asked which account a session uses (detect-account.ts), kept so that leaving the pane, switching
// to the screen and back, or restarting the dashboard does not lose it. Keyed by the omp session's log: the account is
// pinned to that session, and a new or resumed session is a different key. Kept for a week and never needs a credential.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";
import type { Detected } from "./detect-account.ts";

export const KEEP_MS = 7 * 24 * 3600_000;
export const MAX_KEPT = 200;

const valid = (v: unknown): v is Detected => {
  const d = v as Record<string, unknown> | null;
  return typeof d === "object" && d !== null && typeof d.provider === "string" && (d.account === null || typeof d.account === "string") && Number.isFinite(d.at);
};

export class DetectedStore {
  private rows = new Map<string, Detected>();
  private loaded = false;

  constructor(private readonly file = join(CONFIG_DIR, "detected-accounts.json")) {}

  private load(): Map<string, Detected> {
    if (!this.loaded) {
      this.loaded = true;
      try {
        const o: unknown = JSON.parse(readFileSync(this.file, "utf8"));
        this.rows = new Map(typeof o === "object" && o !== null ? Object.entries(o).filter((e): e is [string, Detected] => valid(e[1])) : []);
      } catch {
        this.rows = new Map();
      }
    }
    return this.rows;
  }

  get(key: string, now = Date.now()): Detected | null {
    const hit = this.load().get(key);
    return hit && now - hit.at < KEEP_MS ? hit : null;
  }

  set(key: string, d: Detected, now = Date.now()): void {
    const live = [...this.load()].filter(([k, v]) => k !== key && now - v.at < KEEP_MS).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_KEPT - 1);
    this.rows = new Map([...live, [key, d]]);
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(Object.fromEntries(this.rows), null, 2), { mode: 0o600 });
    renameSync(tmp, this.file);
  }
}

let shared: DetectedStore | null = null;
export const detectedAccounts = (): DetectedStore => (shared ??= new DetectedStore());
/** Swaps the shared store (tests, or a different config directory). */
export const useDetectedAccounts = (store: DetectedStore | null): void => {
  shared = store;
};
