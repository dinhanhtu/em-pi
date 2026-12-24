// The collection of live routing decisions (contract EPI-ROUTE-CT-002): one JSON row per route
// attempt in model/data/live.jsonl — the fine-tune set the seed data could never be. A row is
// written when its outcome is known (confirmed, overridden by a manual send, cancelled, expired,
// or off/none at attempt time), so the file stays append-only and the harness reads it unchanged.
// A collection failure never blocks routing: it is counted once and rides the status payload.

import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";
import { usage } from "./usage.ts";

export const LIVE_CAP_ROWS = 20_000;
export const SESSION_WINDOW_MS = 120_000;

export interface Shown {
  panes: string[];
  projects: string[];
  docs: string[];
  entries: string[];
}

/** The decision as it lands in the file: loose on purpose, so ask, off and reject need no branch here. */
export type RowDecision = Record<string, unknown> | null;

export interface LiveRow {
  ts: number;
  port: number;
  text: string;
  shown: Shown;
  proposed: RowDecision;
  accepted: RowDecision;
  edited: boolean;
  off?: string;
}

interface Pending {
  row: LiveRow;
  skip: number;
}

const norm = (s: string): string => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Everything past the addressing prefix the model counted ("tell atlas to x" -> "x"): what a manual send must equal to count as the same message. A skip that covers the whole line sends the line. */
export const dropSkip = (text: string, skip: number): string => {
  const words = text.trim().split(/\s+/);
  return skip > 0 && words.length > skip ? words.slice(skip).join(" ") : text.trim();
};

export class LiveCollect {
  private pending = new Map<string, Pending>();
  private rows = -1;
  private failures = 0;

  constructor(
    private readonly file: () => string = () => process.env.EM_PI_LIVE_FILE?.trim() || join(import.meta.dir, "..", "model", "data", "live.jsonl"),
    private readonly now: () => number = Date.now,
    private readonly cap: number = LIVE_CAP_ROWS,
    // Injectable so a test process never taps the real usage log, even when an
    // earlier suite built the usage singleton with recording already on.
    private readonly logger: (label: string) => void = (label) => usage().append([{ t: this.now(), k: "tap", l: label }]),
  ) {}

  /** Takes the attempt. A proposal stays pending until its outcome; anything resolved now is written. Returns the id for a pending proposal, "" otherwise. */
  record(entry: { text: string; port: number; shown: Shown; proposed: RowDecision; off?: string; skip?: number }): string {
    this.expire();
    const row: LiveRow = { ts: this.now(), port: entry.port, text: entry.text, shown: entry.shown, proposed: entry.proposed, accepted: null, edited: false, ...(entry.off ? { off: entry.off } : {}) };
    if (entry.proposed && entry.off === undefined) {
      const id = randomBytes(8).toString("hex");
      this.pending.set(id, { row, skip: entry.skip ?? 0 });
      return id;
    }
    this.write(row);
    return "";
  }

  /** The outcome of a pending proposal: the decision actually carried out; edited defaults to "differs from the proposal". */
  finish(id: string, action: RowDecision, edited?: boolean): boolean {
    const p = this.pending.get(id);
    if (!p) return false;
    this.pending.delete(id);
    p.row.accepted = action;
    // a declined proposal is not a manual override: nothing was carried to a pane
    p.row.edited = action === null ? false : edited ?? JSON.stringify(action) !== JSON.stringify(p.row.proposed);
    this.write(p.row);
    return true;
  }

  /** A manual send closes the pending proposal carrying the same message: the send is what the person actually accepted. */
  noticeSend(paneId: string, text: string): void {
    const said = norm(text);
    for (const [id, p] of [...this.pending]) {
      if (norm(p.row.text) !== said && norm(dropSkip(p.row.text, p.skip)) !== said) continue;
      const proposed = p.row.proposed as { do?: string; pane?: string } | null;
      this.finish(id, { do: "forward", pane: paneId, skill: null, skip: 0 }, !(proposed?.do === "forward" && proposed.pane === paneId));
      return;
    }
  }

  /** A proposal nobody answered within the window is a row with accepted null. */
  expire(now = this.now()): void {
    for (const [id, p] of [...this.pending]) {
      if (now - p.row.ts > SESSION_WINDOW_MS) {
        this.pending.delete(id);
        this.write(p.row);
      }
    }
  }

  count(): number {
    if (this.rows < 0) this.rows = this.readAll().length;
    return this.rows;
  }

  failed(): number {
    return this.failures;
  }

  private readAll(): string[] {
    try {
      return readFileSync(this.file(), "utf8").split("\n").filter(Boolean);
    } catch {
      return [];
    }
  }

  private write(row: LiveRow): void {
    const file = this.file();
    try {
      if (this.rows < 0) this.rows = this.readAll().length;
      mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
      if (this.rows >= this.cap) {
        // one rewrite trims oldest-first; the count event is why a fine-tune sees fewer rows than attempts
        const lines = this.readAll().slice(-this.cap + 1);
        const tmp = `${file}.tmp`;
        writeFileSync(tmp, `${[...lines, JSON.stringify(row)].join("\n")}\n`, { mode: 0o600 });
        renameSync(tmp, file);
        this.rows = this.cap;
        this.log("router:trim");
      } else {
        appendFileSync(file, `${JSON.stringify(row)}\n`, { mode: 0o600 });
        this.rows++;
      }
      this.log(row.off ? `router:off:${row.off}` : row.accepted ? (row.edited ? "router:edit" : "router:confirm") : "router:unresolved");
    } catch {
      this.failures++; // counted once; status shows it, routing never waits on the disk
    }
  }

  private log(label: string): void {
    try {
      this.logger(label);
    } catch {
      // usage is best-effort like collection
    }
  }
}

let shared: LiveCollect | null = null;
export const liveCollect = (): LiveCollect => (shared ??= new LiveCollect());

/** Test seam: swap the shared store; null restores it. */
export const setLiveCollect = (c: LiveCollect | null): void => {
  shared = c;
};
