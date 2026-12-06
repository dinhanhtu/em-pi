// Messages queued for a pane: "send when it is idle", "send at 9", "send when the quota resets". Kept on the server so they go
// out with the phone switched off, and in a private file because they are your instructions to an agent. A message names the
// pane by tmux server and pane id plus its folder and agent, because pane ids start again from %0 when tmux restarts: it
// must never be typed into whichever pane takes the number.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";

export const MAX_QUEUED = 20;
export const MAX_AHEAD_MS = 8 * 86_400_000;
export const MAX_FILES = 4;
/** Uploads are kept a week; a message with pictures may wait this long plus the day it can go stale. */
export const MAX_FILE_AHEAD_MS = 5 * 86_400_000;
/** A message still waiting this long after its time (the agent never went idle) is dropped, with a notification. */
export const STALE_MS = 24 * 3_600_000;

export interface Queued {
  id: string;
  paneId: string;
  key: string;
  cwd: string;
  agent: string;
  text: string;
  /** Pictures uploaded for this message (paths under the upload folder), typed in as `@path` before the words. */
  files?: string[];
  /** Not sent before this (ms); the time it was queued for "when idle". */
  notBefore: number;
  createdAt: number;
}

const valid = (r: unknown): r is Queued => {
  const q = r as Partial<Queued> | null;
  return !!q && (q.files === undefined || (Array.isArray(q.files) && q.files.every((f) => typeof f === "string"))) && [q.id, q.paneId, q.key, q.cwd, q.agent, q.text].every((v) => typeof v === "string") && Number.isFinite(q.notBefore) && Number.isFinite(q.createdAt);
};

/** What is typed into the agent: `@path` for each picture still on disk, a space, then the words (the composer's shape; the space closes the agent's file picker). */
export function lineOf(q: Pick<Queued, "text" | "files">, exists: (p: string) => boolean = existsSync): { line: string; missing: number } {
  const there = (q.files ?? []).filter(exists);
  return { line: there.length ? `${there.map((f) => `@${f}`).join(" ")} ${q.text}` : q.text, missing: (q.files?.length ?? 0) - there.length };
}

export class QueueStore {
  private rows: Queued[] = [];
  private loaded = false;

  constructor(private readonly file = join(CONFIG_DIR, "queued-messages.json")) {}

  private load(): Queued[] {
    if (!this.loaded) {
      this.loaded = true;
      try {
        const parsed: unknown = JSON.parse(readFileSync(this.file, "utf8"));
        this.rows = Array.isArray(parsed) ? parsed.filter(valid) : [];
      } catch {
        this.rows = [];
      }
    }
    return this.rows;
  }

  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.rows), { mode: 0o600 });
    renameSync(tmp, this.file);
  }

  list(): Queued[] {
    return [...this.load()];
  }

  /** False when the queue is full. */
  add(row: Queued): boolean {
    if (this.load().length >= MAX_QUEUED) return false;
    this.rows.push(row);
    this.save();
    return true;
  }

  remove(id: string): Queued | null {
    const i = this.load().findIndex((r) => r.id === id);
    if (i < 0) return null;
    const [row] = this.rows.splice(i, 1);
    this.save();
    return row!;
  }
}

let shared: QueueStore | null = null;
export const queue = (): QueueStore => (shared ??= new QueueStore());
