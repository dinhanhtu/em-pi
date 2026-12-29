// The text client's share of the dashboard's usage log (POST /api/usage), so its screens, keys and failed requests can be
// reviewed beside the phone's. Labels are the screen and the command key, never what was typed; a pasted run of keys is not logged.

import { RageTaps, Outage, apiLabel, worthReporting } from "../web/src/usageLogic.ts";
import type { UsageEvent } from "../usage.ts";
import { REPEATS, keyName, type Where } from "./usage-context.ts";

const PREFIX = "text client";
const FLUSH_AT = 40;
/** A terminal left open overnight is not a screen being read: time counts for this long after the last key. */
const IDLE_MS = 30_000;

export class TuiUsage {
  private queue: UsageEvent[] = [];
  private screenName = "";
  private since = 0;
  private lastKey = 0;
  private readonly rage = new RageTaps();
  private readonly outage = new Outage();
  private lost = false;
  private closed = false;

  constructor(
    private readonly post: (events: UsageEvent[]) => Promise<unknown>,
    private readonly now: () => number = Date.now,
    private readonly on = process.env.EM_PI_USAGE !== "0",
  ) {}

  private add(k: UsageEvent["k"], l: string, ms?: number): void {
    if (!this.on) return;
    this.queue.push({ t: this.now(), k, l: `${PREFIX} ${l}`, ...(ms ? { ms } : {}) });
    if (this.queue.length >= FLUSH_AT) void this.flush();
  }

  /** A key was pressed on `at`. `pasted`: it came in one write with others, so it is text going somewhere, not a command. */
  key(k: string, at: Where, pasted = false): void {
    const t = this.now();
    this.lastKey = t;
    const name = keyName(k);
    if (at.typing || pasted || !name) return;
    this.add("tap", `${at.screen}: ${name}`);
    if (this.rage.hit(`${at.screen}:${name}`, t, REPEATS.has(name))) this.add("rage", `${at.screen}: ${name}`);
  }

  /** The screen in view now; a change closes the last visit with its time and opens the next. */
  screen(at: Where): void {
    if (this.closed || at.screen === this.screenName) return;
    this.endVisit();
    this.screenName = at.screen;
    this.since = this.now();
    this.add("view", at.screen);
  }

  private endVisit(): void {
    if (!this.screenName) return;
    const ms = Math.min(this.now() - this.since, Math.max(0, this.lastKey - this.since) + IDLE_MS);
    if (ms > 1000) this.add("dwell", this.screenName, ms);
  }

  /** An answer to a request, or `status` 0 when none came. Only the failures that mean something are kept, one per outage. */
  request(method: string, path: string, status: number, gatewayPage: boolean): void {
    if (status === 0) {
      if (!this.lost) this.add("apifail", "dashboard unreachable (no answer)");
      this.lost = true;
      return;
    }
    this.lost = false;
    const down = this.outage.seen(status, gatewayPage, apiLabel(method, path, status));
    if (down) this.add("apifail", down);
    else if (!gatewayPage && worthReporting(status, path, method)) this.add("apifail", apiLabel(method, path, status));
  }

  /** What is queued goes out in one post; a failed post drops it, since the log is not worth holding the client for. */
  async flush(): Promise<void> {
    const batch = this.queue.splice(0, 50);
    if (batch.length === 0) return;
    await this.post(batch).catch(() => {});
    if (this.queue.length > 0) await this.flush();
  }

  async close(): Promise<void> {
    this.endVisit();
    this.closed = true; // the key that quit may still finish and look at the screen
    await this.flush();
  }
}
