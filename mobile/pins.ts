// Pinned messages: a message of a session kept so you can jump back to it later. Stored on the server (so every
// device sees the same pins) as the position of the message in the session file plus enough to list it.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { CONFIG_DIR } from "./auth.ts";

export type PinKind = "user" | "assistant" | "tool" | "result";
const KINDS: readonly unknown[] = ["user", "assistant", "tool", "result"];

export interface Pin {
  session: string;
  id: string; // the message's entry id
  at: number; // where it opens: the byte offset of its line in the session file
  ts: string;
  kind: PinKind;
  snippet: string;
  project?: string; // the session's project and title, so a list across sessions can name it
  title?: string;
  pinnedAt: number;
}

export const MAX_PINS = 500;
const SNIPPET = 200;
const LABEL = 120;
const KEY = /^[A-Za-z0-9_.:~-]{1,200}$/;
const label = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v.replace(/\s+/g, " ").trim().slice(0, LABEL) : undefined);

/** A pin from a request body, or null when it is not one. */
export function parsePin(body: unknown, now = Date.now()): Pin | null {
  const b = (body ?? {}) as Record<string, unknown>;
  if (typeof b.session !== "string" || !KEY.test(b.session) || typeof b.id !== "string" || !KEY.test(b.id)) return null;
  if (typeof b.at !== "number" || !Number.isSafeInteger(b.at) || b.at < 0) return null;
  if (!KINDS.includes(b.kind)) return null;
  const kind = b.kind as PinKind;
  const text = typeof b.snippet === "string" ? b.snippet.replace(/\s+/g, " ").trim().slice(0, SNIPPET) : "";
  const [project, title] = [label(b.project), label(b.title)];
  return { session: b.session, id: b.id, at: b.at, ts: typeof b.ts === "string" ? b.ts.slice(0, 40) : "", kind, snippet: text, ...(project && { project }), ...(title && { title }), pinnedAt: now };
}

export class PinStore {
  private rows: Pin[] = [];
  private loaded = false;

  constructor(private readonly file = join(CONFIG_DIR, "pins.json")) {}

  private load(): Pin[] {
    if (!this.loaded) {
      this.loaded = true;
      try {
        const parsed = JSON.parse(readFileSync(this.file, "utf8")) as Pin[];
        this.rows = Array.isArray(parsed) ? parsed : [];
      } catch {
        this.rows = [];
      }
    }
    return this.rows;
  }

  private save(): void {
    mkdirSync(dirname(this.file), { recursive: true });
    const tmp = `${this.file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.rows, null, 2), { mode: 0o600 });
    renameSync(tmp, this.file);
  }

  /** The pins of one session, in the order they sit in its file (and so in the conversation). */
  list(session: string): Pin[] {
    return this.load().filter((p) => p.session === session).sort((a, b) => a.at - b.at);
  }

  /** Every pin, most recently pinned first. */
  listAll(): Pin[] {
    return [...this.load()].sort((a, b) => b.pinnedAt - a.pinnedAt);
  }

  /** Pinning a message again keeps the first pin. False when the store is full. */
  add(pin: Pin): boolean {
    const rows = this.load();
    if (rows.some((p) => p.session === pin.session && p.id === pin.id)) return true;
    if (rows.length >= MAX_PINS) return false;
    rows.push(pin);
    this.save();
    return true;
  }

  remove(session: string, id: string): boolean {
    const rows = this.load();
    const i = rows.findIndex((p) => p.session === session && p.id === id);
    if (i < 0) return false;
    rows.splice(i, 1);
    this.save();
    return true;
  }
}

let shared: PinStore | null = null;
export const pins = (): PinStore => (shared ??= new PinStore());
/** Swaps the shared store (tests, or a different config directory). */
export const usePins = (store: PinStore | null): void => {
  shared = store;
};
