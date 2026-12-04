// Keeps the daily-summary settings in ~/.config/em-pi/digest.json and sends the summary when its time comes.

import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";
import { defaultDigest, digestDue, digestPayload, hasActivity, localDay, parseDigestInput, type DigestSettings } from "./digest.ts";
import { localMinutes, minutes } from "./push-prefs.ts";
import type { PushPayload } from "./push.ts";
import { buildSummary, type AgentTotal } from "./stats-summary.ts";

export class Digest {
  constructor(
    private readonly deliver: (p: PushPayload) => Promise<number>,
    private readonly summary: () => Promise<AgentTotal[]> = () => buildSummary("today"),
    private readonly file = join(CONFIG_DIR, "digest.json"),
    private readonly now: () => number = Date.now,
  ) {}

  get(): DigestSettings {
    try {
      return { ...defaultDigest(), ...(JSON.parse(readFileSync(this.file, "utf8")) as Partial<DigestSettings>) };
    } catch {
      return defaultDigest();
    }
  }

  /** Saves what the user chose. Turning it on (or moving the time) after the time has passed today starts tomorrow rather than sending at once. */
  save(input: NonNullable<ReturnType<typeof parseDigestInput>>): DigestSettings {
    const at = this.now();
    const passed = localMinutes(input.tz, at) >= minutes(input.time);
    const next: DigestSettings = { ...input, lastSent: input.enabled && passed ? localDay(input.tz, at) : null };
    mkdirSync(dirname(this.file), { recursive: true });
    writeFileSync(this.file, JSON.stringify(next, null, 2), { mode: 0o600 });
    chmodSync(this.file, 0o600);
    return next;
  }

  /** Sends today's summary now, whatever the settings say; how many devices and app streams it reached. */
  async sendNow(): Promise<number> {
    return this.deliver(digestPayload(await this.summary()));
  }

  /** Called every minute: sends the summary once its time has come. A day with no agent activity sends nothing. */
  async tick(): Promise<boolean> {
    const s = this.get();
    if (!digestDue(s, this.now())) return false;
    this.save({ enabled: s.enabled, time: s.time, tz: s.tz }); // marks today as done before the slow part
    const totals = await this.summary().catch(() => null);
    if (!totals || !hasActivity(totals)) return false;
    await this.deliver(digestPayload(totals));
    return true;
  }

  start(everyMs = 60_000): void {
    setInterval(() => void this.tick().catch((err: Error) => console.warn(`daily summary failed: ${err.message}`)), everyMs).unref();
  }
}
