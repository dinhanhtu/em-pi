// A record of the notifications the server sent or held back, newest first, so "what did I miss?" has an answer after a
// snooze or a night away. Every payload that reaches the delivery step is recorded before the snooze can drop it. The
// file is private to the owner (the texts quote agent output) and keeps at most MAX entries, none older than a week.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";
import type { PushPayload } from "./push.ts";

export const MAX_ALERTS = 100;
export const KEEP_MS = 7 * 24 * 3600_000;
const MAX_TEXT = 300;

export interface Alert {
  id: string;
  /** When it was raised, unix ms. */
  at: number;
  title: string;
  body: string;
  kind: string | null;
  paneId: string | null;
  view: "stats" | "inbox" | "monitor" | null;
  /** True when a snooze stopped it from being sent. */
  held: boolean;
  /** True when the pane's mute stopped it from being sent (absent in entries written before mutes were recorded). */
  muted?: boolean;
}

export class AlertLog {
  private items: Alert[] | null = null;
  private seq = 0;

  constructor(
    private readonly file = join(CONFIG_DIR, "alerts.json"),
    private readonly now: () => number = Date.now,
  ) {}

  private load(): Alert[] {
    if (this.items) return this.items;
    try {
      const o: unknown = JSON.parse(readFileSync(this.file, "utf8"));
      this.items = Array.isArray(o) ? (o as Alert[]).filter((a) => typeof a?.id === "string" && typeof a.at === "number") : [];
    } catch {
      this.items = [];
    }
    return this.items;
  }

  /** Alerts newest first, without those past their week. */
  list(): Alert[] {
    const cutoff = this.now() - KEEP_MS;
    return this.load().filter((a) => a.at >= cutoff);
  }

  record(p: PushPayload, held: boolean, muted = false): void {
    const at = this.now();
    const alert: Alert = {
      id: `${at}-${++this.seq}`,
      at,
      title: p.title.slice(0, MAX_TEXT),
      body: p.body.slice(0, MAX_TEXT),
      kind: p.kind ?? null,
      paneId: p.paneId,
      view: p.view ?? null,
      held,
      ...(muted && { muted: true }),
    };
    this.items = [alert, ...this.list()].slice(0, MAX_ALERTS);
    this.save();
  }

  clear(): void {
    this.items = [];
    this.save();
  }

  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.items), { mode: 0o600 });
    renameSync(tmp, this.file);
  }
}

let shared: AlertLog | null = null;
export const alertLog = (): AlertLog => (shared ??= new AlertLog());

/** Wraps a delivery so each notification is recorded first, marked held when `isSnoozed` says the delivery will drop it. */
export function recorded(deliver: (p: PushPayload) => Promise<number>, log: AlertLog, isSnoozed: () => boolean): (p: PushPayload) => Promise<number> {
  return async (p) => {
    try {
      log.record(p, isSnoozed());
    } catch (err) {
      console.warn(`alert log failed: ${(err as Error).message}`); // a full disk must not stop the notification itself
    }
    return deliver(p);
  };
}

/** For the notifier: a notification a pane's mute held back goes in the log, marked muted. */
export const recordMuted = (log: AlertLog) => (p: PushPayload): void => {
  try {
    log.record(p, false, true);
  } catch (err) {
    console.warn(`alert log failed: ${(err as Error).message}`);
  }
};
