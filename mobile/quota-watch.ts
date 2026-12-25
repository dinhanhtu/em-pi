// Warns when a quota window is nearly used up. A window is warned about once: it is remembered by when it resets, and
// a later reset time (the window rolled over) lets it warn again. The numbers are the quota cache's, refreshed at most
// every 15 minutes while this runs, so the check costs one run of the status-bar script per quarter hour.

import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";
import type { PushPayload } from "./push.ts";
import { DEFAULT_LEVEL, readLevel } from "./quota-level.ts";
import { quotaReader } from "./quota-refresh.ts";
import type { QuotaWindow } from "./quota.ts";
import type { QuotaSnapshot } from "./quota.ts";

const ROLLED_S = 30 * 60; // a reset time this much later is a new window, not the same one read again
const CHECK_MS = 15 * 60_000;

export type Seen = Record<string, number>;

export interface LowWindow {
  key: string;
  label: string;
  window: QuotaWindow["key"];
  remaining: number;
  resetsAt: number | null;
}

/** "2h 10m" / "3d 4h" from `seconds`; "now" when it has passed. */
export function untilLabel(seconds: number): string {
  const m = Math.max(0, Math.round(seconds / 60));
  if (m < 1) return "now";
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
}

/** Windows at or under the limit that have not been warned about for this reset, and the memory updated with them. */
export function lowWindows(snap: QuotaSnapshot, seen: Seen, limit = DEFAULT_LEVEL): { due: LowWindow[]; seen: Seen } {
  const next: Seen = { ...seen };
  const due: LowWindow[] = [];
  for (const p of snap.providers) {
    if (p.staleAt !== undefined) continue; // an old reading says nothing about now
    for (const w of p.windows) {
      if (w.remaining > limit) continue;
      const key = `${p.id}|${w.key}`;
      const at = w.resetsAt ?? 0;
      const before = seen[key];
      if (before !== undefined && at - before < ROLLED_S) continue;
      next[key] = at;
      due.push({ key, label: p.label, window: w.key, remaining: w.remaining, resetsAt: w.resetsAt });
    }
  }
  return { due, seen: next };
}

export function quotaPayload(low: LowWindow, now: number): PushPayload {
  const left = low.remaining < 1 ? "0" : String(Math.round(low.remaining));
  const resets = low.resetsAt ? `Resets in ${untilLabel(low.resetsAt - now / 1000)}.` : "";
  return { title: `${low.label} ${low.window} quota low: ${left}% left`, body: resets, paneId: null, view: "stats", tag: `quota-${low.key}`, kind: "quota" };
}

export class QuotaWatch {
  constructor(
    private readonly deliver: (p: PushPayload) => Promise<number>,
    private readonly read: () => Promise<QuotaSnapshot> = quotaReader({ maxAgeS: CHECK_MS / 1000 }),
    private readonly file = join(CONFIG_DIR, "quota-alerts.json"),
    private readonly now: () => number = Date.now,
    private readonly level: () => number = readLevel,
  ) {}

  private load(): Seen {
    try {
      const o: unknown = JSON.parse(readFileSync(this.file, "utf8"));
      return typeof o === "object" && o !== null ? Object.fromEntries(Object.entries(o).filter((e): e is [string, number] => typeof e[1] === "number")) : {};
    } catch {
      return {};
    }
  }

  /** One check: sends a warning for each window that has newly run low; how many. */
  async check(): Promise<number> {
    const { due, seen } = lowWindows(await this.read(), this.load(), this.level());
    if (due.length === 0) return 0;
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(seen, null, 2), { mode: 0o600 }); // remembered before sending, so a crash cannot repeat it
    chmodSync(this.file, 0o600);
    for (const low of due) await this.deliver(quotaPayload(low, this.now()));
    return due.length;
  }

  start(everyMs = CHECK_MS): void {
    setInterval(() => void this.check().catch((err: Error) => console.warn(`quota check failed: ${err.message}`)), everyMs).unref();
  }
}
