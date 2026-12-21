// Autopilot's switch and its log. The switch is one server-wide setting that always ends on its own, so a forgotten one cannot
// keep approving; the log keeps what it answered and what it left for a person, so nothing it did is silent.

import { appendFileSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";
import type { AutopilotSettings } from "./autopilot-rules.ts";

export const AUTOPILOT_MINUTES = [60, 240, 720] as const;
/** How long a question waits for a person before autopilot answers it. */
export const WAIT_MINUTES = [0, 1, 2, 5, 10] as const;
export const DEFAULT_WAIT = 2;

export class AutopilotStore {
  private cache: AutopilotSettings | null = null;

  constructor(private readonly file = join(CONFIG_DIR, "autopilot.json")) {}

  get(): AutopilotSettings {
    if (this.cache) return this.cache;
    let s: Partial<AutopilotSettings> = {};
    try {
      s = JSON.parse(readFileSync(this.file, "utf8")) as Partial<AutopilotSettings>;
    } catch {
      // never set
    }
    return (this.cache = { until: typeof s.until === "number" && Number.isFinite(s.until) ? s.until : null, ...(typeof s.since === "number" && { since: s.since }), commit: s.commit !== false, choices: s.choices !== false, skip: Array.isArray(s.skip) ? s.skip.filter((n): n is string => typeof n === "string") : [], wait: (WAIT_MINUTES as readonly unknown[]).includes(s.wait) ? (s.wait as number) : DEFAULT_WAIT });
  }

  /** `minutes` starts it for that long (0 ends it); the two switches change what it answers. */
  set(patch: { minutes?: number; commit?: boolean; choices?: boolean; skip?: string[]; wait?: number }, now = Date.now()): AutopilotSettings {
    const cur = this.get();
    const until = patch.minutes === undefined ? cur.until : patch.minutes > 0 ? now + patch.minutes * 60_000 : null;
    this.cache = {
      until,
      // Turning it on starts the count; extending keeps it; ending drops it.
      ...(until !== null && { since: cur.until !== null && cur.until > now && cur.since ? cur.since : now }),
      commit: patch.commit ?? cur.commit,
      choices: patch.choices ?? cur.choices,
      skip: patch.skip ?? cur.skip,
      wait: patch.wait ?? cur.wait,
    };
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.cache), { mode: 0o600 });
    renameSync(tmp, this.file);
    return this.cache;
  }
}

export interface AutopilotEntry {
  at: number;
  /** A routine's gate, or the agent session running in a pane. */
  source: "routine" | "pane";
  id: string;
  title: string;
  /** "resolved": a question it left for you is no longer waiting (you answered it, or the agent moved on). */
  action: "answered" | "left" | "resolved";
  /** What it chose or typed. */
  answer?: string;
  why: string;
}

const ROTATE_BYTES = 200_000;

export class AutopilotLog {
  constructor(private readonly file = join(CONFIG_DIR, "autopilot-log.jsonl")) {}

  record(e: Omit<AutopilotEntry, "at">, now = Date.now()): void {
    mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 });
    try {
      if (statSync(this.file).size > ROTATE_BYTES) renameSync(this.file, `${this.file}.1`);
    } catch {
      // no file yet
    }
    appendFileSync(this.file, `${JSON.stringify({ at: now, ...e, title: e.title.slice(0, 200), ...(e.answer && { answer: e.answer.slice(0, 300) }) })}\n`, { mode: 0o600 });
  }

  /** The newest `n` entries, newest first. */
  recent(n = 30): AutopilotEntry[] {
    let text = "";
    try {
      text = readFileSync(this.file, "utf8");
    } catch {
      return [];
    }
    const out: AutopilotEntry[] = [];
    for (const line of text.split("\n").reverse()) {
      try {
        const e = JSON.parse(line) as AutopilotEntry;
        if (typeof e.at === "number" && typeof e.title === "string") out.push(e);
      } catch {
        // a half-written line
      }
      if (out.length >= n) break;
    }
    return out;
  }
}

let store: AutopilotStore | null = null;
let log: AutopilotLog | null = null;
export const autopilot = (): AutopilotStore => (store ??= new AutopilotStore());
export const autopilotLog = (): AutopilotLog => (log ??= new AutopilotLog());
