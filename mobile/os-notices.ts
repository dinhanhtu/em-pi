// The desktop notifications os-notice-listener.ts hears on the PC (Teams, chat, mail, whatever the notification daemon shows), kept for
// the Inbox so they can be read later and marked read in a batch. Private to the owner (the texts quote messages); at most MAX
// entries, none older than two weeks. Unlike alert-log.ts these are not pushes of ours: they only wait here.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";

export const MAX_NOTICES = 300;
export const KEEP_MS = 14 * 24 * 3600_000;
const MAX_TEXT = 600;
const MAX_APP = 80;

export interface OsNotice {
  id: string;
  /** When the PC showed it, unix ms. */
  at: number;
  app: string;
  title: string;
  body: string;
  /** When it was marked read, unix ms; null while it waits. */
  readAt: number | null;
}

export interface NoticeInput {
  app?: unknown;
  title?: unknown;
  body?: unknown;
  at?: unknown;
}

const text = (v: unknown, max: number): string => (typeof v === "string" ? v.trim().slice(0, max) : "");

export class OsNoticeLog {
  private items: OsNotice[] | null = null;
  private seq = 0;

  constructor(
    private readonly file = join(CONFIG_DIR, "os-notices.json"),
    private readonly now: () => number = Date.now,
  ) {}

  private load(): OsNotice[] {
    if (this.items) return this.items;
    try {
      const o: unknown = JSON.parse(readFileSync(this.file, "utf8"));
      this.items = Array.isArray(o) ? (o as OsNotice[]).filter((n) => typeof n?.id === "string" && typeof n.at === "number") : [];
    } catch {
      this.items = [];
    }
    return this.items;
  }

  /** Newest first, without those past their two weeks. */
  list(): OsNotice[] {
    const cutoff = this.now() - KEEP_MS;
    return this.load().filter((n) => n.at >= cutoff);
  }

  unread(): number {
    return this.list().filter((n) => n.readAt === null).length;
  }

  /** Adds one; null when it has no words, or when the same app, title, body and second is already here (a sender that retried). */
  add(input: NoticeInput): OsNotice | null {
    const title = text(input.title, MAX_TEXT);
    const body = text(input.body, MAX_TEXT);
    if (!title && !body) return null;
    const app = text(input.app, MAX_APP);
    const at = typeof input.at === "number" && Number.isFinite(input.at) && input.at > 0 ? Math.min(Math.round(input.at), this.now()) : this.now();
    const kept = this.list();
    if (kept.some((n) => n.at === at && n.app === app && n.title === title && n.body === body)) return null;
    const notice: OsNotice = { id: `${this.now()}-${++this.seq}`, at, app, title, body, readAt: null };
    this.items = [notice, ...kept].sort((a, b) => b.at - a.at).slice(0, MAX_NOTICES);
    this.save();
    return notice;
  }

  /** Marks the named ones read (or unread again); ids that are not here are ignored. Returns how many changed. */
  mark(ids: readonly string[], read: boolean): number {
    const want = new Set(ids);
    const at = this.now();
    let changed = 0;
    this.items = this.list().map((n) => {
      if (!want.has(n.id) || (n.readAt !== null) === read) return n;
      changed++;
      return { ...n, readAt: read ? at : null };
    });
    if (changed > 0) this.save();
    return changed;
  }

  /** Drops the read ones: the list a person has finished with. */
  clearRead(): number {
    const before = this.list();
    this.items = before.filter((n) => n.readAt === null);
    if (this.items.length !== before.length) this.save();
    return before.length - this.items.length;
  }

  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.items), { mode: 0o600 });
    renameSync(tmp, this.file);
  }
}

let shared: OsNoticeLog | null = null;
export const osNotices = (): OsNoticeLog => (shared ??= new OsNoticeLog());
