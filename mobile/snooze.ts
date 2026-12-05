// Snooze: one server-wide switch that holds back every notification (questions and approvals too) until a set time, for all
// devices at once. A dropped notification is not replayed afterwards, like one held back by quiet hours. It always ends on
// its own (at most 4 hours), so a forgotten snooze cannot hide an agent that is stuck for the rest of the day.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";
import type { PushPayload } from "./push.ts";

export const SNOOZE_MINUTES = [60, 240] as const;

export class SnoozeStore {
  private ends: number | null = null;
  private loaded = false;

  constructor(private readonly file = join(CONFIG_DIR, "snooze.json")) {}

  /** When the snooze ends, or null when alerts are on. */
  until(now = Date.now()): number | null {
    if (!this.loaded) {
      this.loaded = true;
      try {
        const t = (JSON.parse(readFileSync(this.file, "utf8")) as { until?: unknown }).until;
        if (typeof t === "number" && Number.isFinite(t)) this.ends = t;
      } catch {
        this.ends = null;
      }
    }
    return this.ends !== null && this.ends > now ? this.ends : null;
  }

  /** Snoozes for `minutes`, or ends it with 0. */
  set(minutes: number, now = Date.now()): void {
    this.until(now); // load first, so a later read does not overwrite this value from the file
    this.ends = minutes > 0 ? now + minutes * 60_000 : null;
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify({ until: this.ends }), { mode: 0o600 });
    renameSync(tmp, this.file);
  }
}

let shared: SnoozeStore | null = null;
export const snooze = (): SnoozeStore => (shared ??= new SnoozeStore());

/** Wraps a delivery so nothing is sent while snoozed; 0 devices reached. */
export function snoozable(deliver: (p: PushPayload) => Promise<number>, store: SnoozeStore, now = Date.now): (p: PushPayload) => Promise<number> {
  return async (p) => {
    if (store.until(now()) !== null) {
      console.log(`snoozed: dropped ${p.tag} "${p.title}"`);
      return 0;
    }
    return deliver(p);
  };
}
