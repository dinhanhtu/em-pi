// A private log of how this dashboard is used, so the next features follow what is tapped and what breaks instead of guesses.
// It is one JSON line per event in the config folder and never leaves this machine. Events carry a screen name or a button's
// own label, never typed text, pane output or a path with ids; the client enforces that and the server trims what it receives.

import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";

/** view: a screen opened. dwell: seconds-worth of visible time on one. tap: a button or link. rage: the same one hit 3 times in a second, i.e. it did not seem to work. error: a script error. apifail: a request the server refused or lost. */
export const KINDS = ["view", "dwell", "tap", "rage", "error", "apifail"] as const;
export type Kind = (typeof KINDS)[number];

export interface UsageEvent {
  t: number;
  k: Kind;
  l: string;
  /** Visible time on the screen in ms, for dwell. */
  ms?: number;
}

export const MAX_BATCH = 50;
const MAX_LABEL = 80;
const ROTATE_BYTES = 2_000_000;
const DAY = 86_400_000;

/** The events in a posted batch that are well formed; anything else is dropped, not repaired. */
export function cleanEvents(raw: unknown, now: number): UsageEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: UsageEvent[] = [];
  for (const e of raw.slice(0, MAX_BATCH) as Array<Partial<UsageEvent> | null>) {
    if (!e || typeof e.l !== "string" || !e.l.trim() || !(KINDS as readonly unknown[]).includes(e.k)) continue;
    // A phone that was offline sends old events with their own time; one with a clock far off is stamped on arrival instead.
    const t = typeof e.t === "number" && Number.isFinite(e.t) && e.t <= now + 60_000 && e.t > now - 7 * DAY ? Math.round(e.t) : now;
    const ev: UsageEvent = { t, k: e.k as Kind, l: e.l.trim().replace(/\s+/g, " ").slice(0, MAX_LABEL) };
    if (e.k === "dwell") {
      if (typeof e.ms !== "number" || !(e.ms > 0)) continue;
      ev.ms = Math.min(Math.round(e.ms), 3_600_000);
    }
    out.push(ev);
  }
  return out;
}

export interface Ranked {
  label: string;
  count: number;
  /** When it last happened, unix ms: a count of problems fixed days ago reads the same as one that is still going. */
  last: number;
  /** Visible seconds, for screens. */
  seconds?: number;
  /** Visits to a screen that ended within QUICK_MS: a screen opened by a slip, or one that did not show what was wanted. */
  quick?: number;
  /** Quick visits that went straight back to the screen the visitor came from: a slip, where a quick hop onward is just moving through. */
  bounced?: number;
}

export interface UsageSummary {
  days: number;
  events: number;
  /** When the oldest event counted happened, unix ms, or null with none. */
  since: number | null;
  views: Ranked[];
  taps: Ranked[];
  rage: Ranked[];
  errors: Ranked[];
  apifail: Ranked[];
}

const TOP = 15;
/** Under this a visit is a glance or a slip, not a read: hopping through panes makes most of them, so a share is only a hint. */
export const QUICK_MS = 3000;

/** Per screen, the quick visits followed at once by the screen before them. The client logs a visit's dwell just before the next view event, so the order of the two is the walk. */
function bouncedViews(events: UsageEvent[]): Map<string, number> {
  const out = new Map<string, number>();
  let prev = "";
  let cur = "";
  let quick = false;
  for (const e of events) {
    if (e.k === "dwell") quick = e.l === cur && (e.ms ?? 0) < QUICK_MS;
    else if (e.k === "view") {
      if (quick && e.l === prev) out.set(cur, (out.get(cur) ?? 0) + 1);
      quick = false;
      prev = cur;
      cur = e.l;
    }
  }
  return out;
}

export class UsageLog {
  constructor(
    private readonly file = join(CONFIG_DIR, "usage.jsonl"),
    private readonly now: () => number = Date.now,
    readonly enabled = process.env.EM_PI_USAGE !== "0",
  ) {}

  append(events: UsageEvent[]): number {
    if (!this.enabled || events.length === 0) return 0;
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    // The log stays small: past the limit it becomes the one backup the summary also reads, replacing the last.
    if (existsSync(this.file) && statSync(this.file).size > ROTATE_BYTES) renameSync(this.file, `${this.file}.1`);
    appendFileSync(this.file, events.map((e) => JSON.stringify(e)).join("\n") + "\n", { mode: 0o600 });
    return events.length;
  }

  private read(): UsageEvent[] {
    const out: UsageEvent[] = [];
    for (const f of [`${this.file}.1`, this.file]) {
      let text = "";
      try {
        text = readFileSync(f, "utf8");
      } catch {
        continue;
      }
      for (const line of text.split("\n")) {
        try {
          const e = JSON.parse(line) as UsageEvent;
          if (typeof e.t === "number" && typeof e.l === "string" && (KINDS as readonly string[]).includes(e.k)) out.push(e);
        } catch {
          // a half-written last line
        }
      }
    }
    return out;
  }

  summary(days: number): UsageSummary {
    const from = this.now() - days * DAY;
    const mine = this.read().filter((e) => e.t >= from);
    const rank = (kind: Kind): Ranked[] => {
      const by = new Map<string, Ranked>();
      for (const e of mine) {
        if (e.k !== kind) continue;
        const r = by.get(e.l) ?? { label: e.l, count: 0, last: e.t };
        r.count++;
        if (e.t > r.last) r.last = e.t;
        by.set(e.l, r);
      }
      return [...by.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)).slice(0, TOP);
    };
    const views = rank("view");
    const bounces = bouncedViews(mine);
    for (const v of views) {
      const stays = mine.filter((e) => e.k === "dwell" && e.l === v.label);
      v.seconds = Math.round(stays.reduce((n, e) => n + (e.ms ?? 0), 0) / 1000);
      v.quick = stays.filter((e) => (e.ms ?? 0) < QUICK_MS).length;
      v.bounced = bounces.get(v.label) ?? 0;
    }
    return { days, events: mine.length, since: mine.reduce<number | null>((m, e) => (m === null || e.t < m ? e.t : m), null), views, taps: rank("tap"), rage: rank("rage"), errors: rank("error"), apifail: rank("apifail") };
  }
}

let shared: UsageLog | null = null;
export const usage = (): UsageLog => (shared ??= new UsageLog());
